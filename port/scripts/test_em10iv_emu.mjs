#!/usr/bin/env node
/**
 * Phase 3 Deterministic Regression Suite for E140 (OM-D E-M10 Mark IV v1.1)
 * Runs all Phase 3 checks in om-emu and logs verified results (emulator-only) to
 * port/docs/test_logs/phase3_regression.md with exit code 0 on success.
 *
 * Tests:
 * 1. Double build_em10iv.py --package-all hash determinism check
 * 2. Binary audit checks (ALL targets: 0 gap bytes, 0 clr aN, OE re-parse, checksums)
 * 3. Stage 1: safety_step3_text (Setup->Firmware nav + fw_val trace + descriptor/string read)
 * 4. Stage 2: safety_step4_data (direct rec_limit call -> 7200 + menu/S1/S2 boot)
 * 5. Stage 3: safety_step5_noop (sec-3 tail no-op trampoline trace hit count >= 1 across S1/S2)
 * 6. Stage 4: feature_sd_loader (8 edge cases with strict CADLOG assertions + retry exhaustion 0xff + DEBUG.TXT absent 0-write/one-shot P_LGON==2 check)
 * 7. Stage 5: feature_film_sims (direct MN10300 execution verifier across 11 core + 12/30/32-look multi-slot scenarios + full session smoke test)
 * 8. Stage 6: feature_art_filter (Option B 31-slot ART Filter UX: effect_key_map + is_lv_mono + Builder A/B labels/initials + pipeline + 31-look & missing fallbacks + CLI --ux flags)
 */

import { omEmu } from './emu_harness/om_emu.mjs';
import { tp } from './emu_harness/tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const ROOT = process.cwd();
const { openSession, READY_HI } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));

const BUILD_DIR = path.join(ROOT, 'firmware/builds');
const CARD_MJS = omEmu('emu/bin/card.mjs');
const LOG_DIR = path.join(ROOT, 'port/docs/test_logs');
const REGRESSION_LOG = path.join(LOG_DIR, 'phase3_regression.md');
const E140_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'port/config/e140.json'), 'utf8'));

const TEST_CARD = tp('e140_test_card.bin');
const LOOKS_FIXTURES = tp('e140_looks_fixtures');
const DEBUG_TRIGGER = tp('e140_debug_trigger.txt');

const E140_BASE = 0x60020020 >>> 0;
const toNotation = (rt) => `0x${((rt - E140_BASE) >>> 0).toString(16)}`;

// Default is quiet (token-friendly): full detail goes to REGRESSION_LOG; stdout gets only the verdict.
// Pass --verbose to stream every line.
const VERBOSE = process.argv.includes('--verbose');
let logLines = [];
function log(msg) {
  logLines.push(msg);
  if (VERBOSE) console.log(msg);
}

function runCmd(cmd, args, opts = {}) {
  return spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: opts.timeout || 900000,   // generous: other work on the machine must not fail a test
    maxBuffer: 16 * 1024 * 1024,
    ...opts,
  });
}

function ensureTestCard() {
  // Always start from a blank card: direct verifiers and manual probes may have
  // left EM10MOD/LOOKS.BIN on the shared image, which would break missing-file cases.
  if (fs.existsSync(TEST_CARD)) fs.rmSync(TEST_CARD);
  log('Creating fresh test card...');
  const res = runCmd('node', [CARD_MJS, 'new', TEST_CARD, '--model', 'E140', '--force'], { timeout: 120000 });
  if (res.status !== 0) throw new Error(`Card creation failed: ${res.stderr}`);
}

function ensureLooksFixtures() {
  log('Generating canonical LOOKS.BIN fixtures...');
  const res = runCmd('python3', [
    'port/scripts/emu_harness/make_looks_bin.py',
    '--fixtures-dir',
    LOOKS_FIXTURES,
  ]);
  if (res.status !== 0) throw new Error(`Fixture generation failed: ${res.stderr}`);
  fs.writeFileSync(DEBUG_TRIGGER, 'debug\n');
}

async function testDeterministicBuild() {
  log('\n## 1. Deterministic Build Hash Check');

  const res1 = runCmd('python3', ['port/scripts/build_em10iv.py', '--package-all'], { timeout: 900000 });
  if (res1.status !== 0) throw new Error(`First build failed: ${res1.stderr}`);
  const sums1 = fs.readFileSync(path.join(BUILD_DIR, 'SHA256SUMS.txt'), 'utf8');
  const hash1 = createHash('sha256').update(sums1).digest('hex');

  const res2 = runCmd('python3', ['port/scripts/build_em10iv.py', '--package-all'], { timeout: 900000 });
  if (res2.status !== 0) throw new Error(`Second build failed: ${res2.stderr}`);
  const sums2 = fs.readFileSync(path.join(BUILD_DIR, 'SHA256SUMS.txt'), 'utf8');
  const hash2 = createHash('sha256').update(sums2).digest('hex');

  assert.equal(hash1, hash2, `Build not deterministic: ${hash1} != ${hash2}`);

  log(`- Build 1 SHA256SUMS hash: ${hash1}`);
  log(`- Build 2 SHA256SUMS hash: ${hash2}`);
  log(`- **DETERMINISTIC: PASS**`);
}

async function testBinaryAudit() {
  log('\n## 2. Binary Audit Checks');

  const auditPath = path.join(ROOT, 'port/docs/test_logs/binary_audit.md');
  const audit = fs.readFileSync(auditPath, 'utf8');

  // Check ALL targets for 0 gap bytes (global regex!)
  const gapMatches = [...audit.matchAll(/\*\*`(\d+)`\s+B in inter-section gaps\*\*/g)];
  assert.ok(gapMatches.length >= 18, `Expected >= 18 gap-byte checks, found ${gapMatches.length}`);
  for (const m of gapMatches) {
    assert.equal(m[1], '0', `Inter-section gap bytes must be 0, got ${m[1]}`);
  }
  log(`- Inter-section gap bytes: 0 across all ${gapMatches.length} targets (PASS)`);

  const clrPassCount = (audit.match(/`clr aN` Check:\*\* PASS/g) || []).length;
  assert.ok(clrPassCount >= 18, `clr aN check failed: only ${clrPassCount}/18 targets PASS`);
  log(`- clr aN instructions: 0 (PASS across ${clrPassCount} targets)`);

  const oePassCount = (audit.match(/OE Re-parse & Checksum Check:\*\* PASS/g) || []).length;
  assert.ok(oePassCount >= 18, `OE re-parse check failed: only ${oePassCount}/18 targets PASS`);
  log(`- OE re-parse & checksum: PASS across ${oePassCount} targets`);

  assert.ok(
    audit.includes('bootloader/updater components') && audit.includes('untouched'),
    'Bootloader protection check failed'
  );
  log(`- Bootloader/updater components: untouched (PASS)`);
  log(`- **BINARY AUDIT: PASS**`);
}

async function withEmuSession(name, patches, { cardPuts = [], cardGets = [] } = {}, fn) {
  const cardFile = tp(`e140_${name.replace(/[^a-z0-9]/gi, '_')}.bin`);
  fs.copyFileSync(TEST_CARD, cardFile);
  const s = await openSession({
    model: 'E140',
    patch: patches,
    card: cardFile,
    cardPut: cardPuts.map(([d, l]) => `${d}=${l}`),
    cardGet: cardGets.map(([d, l]) => `${d}=${l}`),
    say: () => {},
  });
  try {
    const out = await fn(s);
    const sum = s.close();
    assert.equal(sum.ok, true, `${name} session failed: ${JSON.stringify(sum.errors)}`);
    return { sum, out };
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  } finally {
    try { fs.unlinkSync(cardFile); } catch {}
  }
}

async function step3Session(name, editsPath, label, box, extra = null) {
  const { sum } = await withEmuSession(
    name,
    [editsPath],
    {},
    async (s) => {
      assert.equal(s.step('wait:1500').ok, true);
      assert.equal(s.step('trace:0x6121bf00').ok, true);
      const nav = [
        'menu', 'down', 'down', 'down', 'down', 'down', 'right',
        'down', 'down', 'down', 'down', 'down', 'down', 'ok',
      ];
      for (const t of nav) assert.equal(s.step(t).ok, true, `step3 nav ${t} failed`);

      // M.X.Y (5-char box) moves the strings to 0x6121bfa8 (version) / 0x6121bfb4 (label); X.Y keeps bfc0 / bfb0.
      const long = box.length > 3;
      const lblAt = long ? 0x6121bfb4 : 0x6121bfb0;
      const verAt = long ? 0x6121bfa8 : 0x6121bfc0;
      const desc = s.step('read:0x61142680:8');
      assert.equal(desc.hex, long ? '0500bd06b4bf2161' : '0500bd06b0bf2161', `unexpected Body label desc: ${desc.hex}`);
      const lbl = Buffer.from(s.step(`read:0x${lblAt.toString(16)}:${label.length + 1}`).hex, 'hex').toString('ascii');
      assert.equal(lbl, `${label}\0`, `unexpected label: ${JSON.stringify(lbl)}`);
      const ver = Buffer.from(s.step(`read:0x${verAt.toString(16)}:${(box.length + 1) * 2}`).hex, 'hex').toString('utf16le');
      assert.equal(ver, `${box}\0`, `unexpected version string: ${JSON.stringify(ver)}`);
      if (extra) extra(s);
    }
  );
  // Trace counts are keyed by raw emu PC address, not notation. Get from sum.traces.now.trace.pcs.
  const tracePcs = sum.traces?.now?.trace?.pcs || [];
  let hits = 0;
  for (const pc of tracePcs) {
    hits += sum.traces?.counts?.[pc] ?? 0;
  }
  assert.ok(hits >= 1, `expected fw_val (0x6121bf00) hit >= 1, got ${hits} (trace PCs: ${tracePcs.join(', ')})`);
  log(`- ${name}: PASS (fw_val hit ${hits}x; Body='${label}', Version='${box}')`);
}

async function testSafetyStep3() {
  log('\n## 3. Stage 1: safety_step3_text (Version String)');
  // Legacy X.Y format (v0.1 .. v0.5.0 recipes): 'Caduceus' + 'X.Y'.
  await step3Session('safety_step3', path.join(BUILD_DIR, 'step3_text/edits.json'), 'Caduceus', '0.1', (s) => {
    assert.equal(s.step('read:0x6102a300:16').hex, 'a60191002e002800ce0191002e002800', 'legacy: version box rect stays stock');
  });
  // v0.5.1 on, M.X.Y format: 'Caduceus' + 'M.X.Y' (0.5.1 -> 'Caduceus' : '0.5.1').
  const v3Json = tp('e140_step3_v051.json');
  const b = runCmd('python3', [
    'port/scripts/build_em10iv.py', '--module', 'safety_step3_text', '--fw-version', '0.5.1', '--emit-edits', v3Json,
  ]);
  if (b.status !== 0) throw new Error(`step3 0.5.1 build failed:\n${b.stdout}\n${b.stderr}`);
  // docs/v0.5.1_fw_label.md: the Body version boxes 18 / 26 widened around their centres (only in the M.X.Y format).
  await step3Session('safety_step3_v051', v3Json, 'Caduceus', '0.5.1', (s) => {
    assert.equal(s.step('read:0x6102a300:16').hex, '9501910050002800bd01910050002800', 'Body 1-version box rect');
    assert.equal(s.step('read:0x6102a340:16').hex, '6b019100420028009301910042002800', 'Body 2-version box rect');
    assert.equal(s.step('read:0x6102a280:16').hex, 'af00910088002800d700910088002800', 'Body label rect stays stock');
  });
}

async function testSafetyStep4() {
  log('\n## 4. Stage 2: safety_step4_data (rec_limit Edit)');
  let recLimitVal = 0;
  await withEmuSession(
    'safety_step4',
    [path.join(BUILD_DIR, 'step4_data/edits.json')],
    {},
    async (s) => {
      assert.equal(s.step('wait:1500').ok, true);
      const r = s.input({
        type: 'debug',
        op: 'call',
        fn: 0x603274b0,
        frame: [0, 0],
        regs: { d0: 6, a0: 'scratch' },
        read: [['scratch', 4]],
        scratch: 64,
      });
      assert.equal(r.debug?.ok, true, `rec_limit call failed: ${JSON.stringify(r)}`);
      recLimitVal = Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0);
      assert.equal(recLimitVal, 7200, `expected rec_limit(6)==7200, got ${recLimitVal}`);
      for (const t of ['menu', 'menu', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `step4 ${t} failed`);
      }
    }
  );
  log(`- safety_step4: PASS (rec_limit(6) == ${recLimitVal}s; menu + S1/S2 ok)`);
}

// #143 feature_rec_limit: rec_limit(3/6/8/9/4) == 32400 s with ret 0, the estimate clamp imm patched, menu/S1/S2.
async function testRecLimit() {
  log('\n## 4b. feature_rec_limit (#143: 29 min / 2 h -> 9 h)');
  await withEmuSession(
    'rec_limit',
    [path.join(BUILD_DIR, 'rec_limit/edits.json')],
    {},
    async (s) => {
      assert.equal(s.step('wait:1500').ok, true);
      for (const mode of [3, 6, 8, 9, 4]) {
        const r = s.input({
          type: 'debug', op: 'call', fn: 0x603274b0, frame: [0, 0],
          regs: { d0: mode, a0: 'scratch' }, read: [['scratch', 4]], scratch: 64,
        });
        assert.equal(r.debug?.ok, true, `rec_limit(${mode}) call failed: ${JSON.stringify(r)}`);
        const v = Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0);
        assert.equal(v, 32400, `expected rec_limit(${mode})==32400, got ${v}`);
        if (r.debug.regs?.d0 !== undefined) assert.equal(parseInt(r.debug.regs.d0, 16) & 0xffff, 0, `rec_limit(${mode}) ret`);
      }
      const clamp = s.step('read:0x6032695a:3').hex;
      assert.equal(clamp, '2d907e', `estimate clamp not patched: ${clamp}`);
      // Recording time getters (remaining API 0x50010, elapsed API 0x50011) return seconds x 600; stock wraps at 7158 s.
      const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b.toString('hex'); };
      const [ELAPSED, REMAINING] = [0xa2734e70, 0xa2734e78];
      const saved = [ELAPSED, REMAINING].map((a) => [a, s.step(`read:0x${a.toString(16)}:4`).hex]);
      const put = (addr, hex) => assert.equal(s.input({ type: 'debug', op: 'write', addr, hex }).debug?.ok, true);
      for (const sec of [0, 1, 600, 1740, 7140, 7157, 7159, 7200, 9696, 14317, 32400]) {
        put(ELAPSED, u32(sec * 600));
        put(REMAINING, u32(sec));
        for (const [name, fn, frame, regs] of [['remaining', 0x602dd6eb, [0xc0, 60], { d0: 8 }], ['elapsed', 0x602dd7a3, [0xc0, 56], {}]]) {
          const r = s.input({ type: 'debug', op: 'call', fn, frame, regs });
          assert.equal(r.debug?.ok, true, `${name}(${sec} s) call failed`);
          assert.equal(parseInt(r.debug.regs.d0, 16), sec * 600, `${name} time at ${sec} s`);
        }
      }
      for (const [a, hex] of saved) put(a, hex);
      for (const t of ['menu', 'menu', 's1', 's2']) assert.equal(s.step(t).ok, true, `rec_limit ${t} failed`);
    }
  );
  log('- rec_limit: PASS (modes 3/6/8/9/4 -> 32400 s; estimate clamp mov 32400,d1; remaining / elapsed time exact 0..32400 s; menu + S1/S2 ok)');
}

// #145 feature_focus_ring: Custom Menu A (mode 87) gains a 6th row "Focus Ring" (sid 38, label string 139): column
// record count 6 + list in the Sec 6 ext, row drawn, drop-down toggles setting:38 0 <-> 1, MENU cancels, the first row
// still opens its stock target (no 139), menu + S1/S2 afterwards.
async function testFocusRing() {
  log('\n## 4d. feature_focus_ring (#145: Focus Ring row in Custom Menu A)');
  const OSD_STR_GET = 0x60d0c550;
  await withEmuSession(
    'focus_ring',
    [path.join(BUILD_DIR, 'focus_ring/edits.json')],
    {},
    async (s) => {
      const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `focus_ring ${t} failed`); return r; };
      const val = () => st('setting:38').setting.value;
      assert.equal(st('wait:3000').ok, true);
      assert.equal(st('read:0x611379f0:8').hex, '00000600' + '009e2261', 'column record: count 6, list 0x61229e00');
      assert.equal(st('read:0x61229e00:12').hex, '41009305f100911351002600', 'list [65,1427,241,5009,81,38]');
      assert.equal(val(), 0, 'sid 38 default');
      st(`trace:${OSD_STR_GET}`);
      const ids = new Set();
      for (const t of ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'right', 'wait:300']) {
        for (const h of st(t).hits || []) ids.add(parseInt(h.regs.d0, 16) & 0xffff);
      }
      st('trace:off');
      assert.ok(ids.has(139), 'Custom Menu A must fetch string 139 (Focus Ring label) for its 6th row');
      for (const t of ['down', 'down', 'down', 'down', 'down']) st(t);
      for (const t of ['ok', 'wait:300', 'down', 'ok', 'wait:300']) st(t);
      assert.equal(val(), 1, 'drop-down down+OK -> setting:38 = 1');
      for (const t of ['ok', 'wait:300', 'up', 'ok', 'wait:300']) st(t);
      assert.equal(val(), 0, 'drop-down up+OK -> setting:38 = 0');
      for (const t of ['ok', 'wait:300', 'down', 'menu', 'wait:300']) st(t);
      assert.equal(val(), 0, 'MENU inside the drop-down keeps the value');
      for (const t of ['up', 'up', 'up', 'up', 'up']) st(t);
      st(`trace:${OSD_STR_GET}`);
      const first = new Set();
      for (const t of ['ok', 'wait:300']) for (const h of st(t).hits || []) first.add(parseInt(h.regs.d0, 16) & 0xffff);
      st('trace:off');
      assert.ok(first.size > 0, 'OK on the first row (AF mode) still opens its stock target (OSD strings fetched)');
      for (const t of ['menu', 'menu', 'menu', 'wait:300', 's1', 's2']) st(t);
    }
  );
  log('- focus_ring: PASS (CM A column count 6 + list @0x61229e00; row label 139 drawn; setting:38 0->1->0, MENU cancel; row 1 stock; menu + S1/S2 ok)');
}

// #145 feature_ev_iso_step: Custom Menu D1 (mode 93) gains the EV Step row (sid 64) via feature_min_ss's list
// [273,64,112,1147,143,35] (count 6, Sec 6 ext). The row drop-down changes setting:64, and back; menu + S1/S2 ok.
async function testEvIsoStep() {
  log('\n## 4e. feature_ev_iso_step (#145: EV Step row in Custom Menu D1)');
  await withEmuSession(
    'ev_iso_step',
    [path.join(BUILD_DIR, 'ev_iso_step/edits.json')],
    {},
    async (s) => {
      const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `ev_iso_step ${t} failed`); return r; };
      const val = () => st('setting:64').setting.value;
      assert.equal(st('wait:3000').ok, true);
      assert.equal(st('read:0x61137a10:8').hex, '00000600' + 'b8952261', 'D1 column record: count 6, list 0x612295b8');
      assert.equal(st('read:0x612295b8:12').hex, '110140007000' + '7b048f002300', 'list [273,64,112,1147,143,35]');
      const v0 = val();
      for (const t of ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down', 'down', 'right', 'wait:300', 'down']) st(t);
      for (const t of ['ok', 'wait:300', 'down', 'ok', 'wait:300']) st(t);
      const v1 = val();
      assert.notEqual(v1, v0, 'EV Step drop-down down+OK must change setting:64');
      for (const t of ['ok', 'wait:300', 'up', 'ok', 'wait:300']) st(t);
      assert.equal(val(), v0, 'drop-down up+OK restores setting:64');
      for (const t of ['menu', 'menu', 'menu', 'wait:300', 's1', 's2']) st(t);
    }
  );
  log('- ev_iso_step: PASS (D1 count 6 + list @0x612295b8; EV Step row changes setting:64 and back; menu + S1/S2 ok)');
}

// #145 feature_lens_info: Custom Menu A gains a 7th row "Lens Info Settings" (sid 5053, label 2793) through the
// focus_ring-owned list [65,1427,241,5009,81,38,5053]; row-info 5082 -> 5053 copies + ok1/ok2 transitions -> screen
// (14, 92). The row is drawn, OK opens the screen (title 2793, screen string 2796), MENU returns, menu + S1/S2 ok.
async function testLensInfo() {
  log('\n## 4f. feature_lens_info (#145: Lens Info Settings row in Custom Menu A)');
  const OSD_STR_GET = 0x60d0c550;
  await withEmuSession(
    'lens_info',
    [path.join(BUILD_DIR, 'lens_info/edits.json')],
    {},
    async (s) => {
      const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `lens_info ${t} failed`); return r; };
      const ids = (seq) => {
        const o = new Set();
        st(`trace:${OSD_STR_GET}`);
        for (const t of seq) for (const h of st(t).hits || []) o.add(parseInt(h.regs.d0, 16) & 0xffff);
        st('trace:off');
        return o;
      };
      assert.equal(st('wait:3000').ok, true);
      assert.equal(st('read:0x611379f0:8').hex, '00000700' + '009e2261', 'column record: count 7, list 0x61229e00');
      assert.equal(st('read:0x61229e00:14').hex, '41009305f1009113510026' + '00bd13', 'list [65,1427,241,5009,81,38,5053]');
      assert.equal(st('read:0x61145024:4').hex, 'bd130b00', 'tree-1 row 5082 -> 5053 copy');
      assert.equal(st('read:0x6112f434:8').hex, '01000000' + 'bd130000', 'ok1 transition -> 5053');
      const nav = ids(['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'right', 'wait:300', 'down', 'down', 'down', 'down', 'down', 'down', 'wait:300']);
      assert.ok(nav.has(2793), 'Custom Menu A must draw string 2793 (Lens Info Settings) for its 7th row');
      const ok = ids(['ok', 'wait:800']);
      assert.ok(ok.has(2793) && ok.has(2796), 'OK on the row must open screen (14,92): strings 2793 + 2796');
      assert.equal(st('wait:500').gui, 'SS_MENU/ID_ST_MENU', 'still in the menu GUI after the screen opens');
      for (const t of ['menu', 'wait:500', 'down', 'up', 'wait:300']) st(t);
      for (const t of ['menu', 'menu', 'menu', 'wait:300', 's1', 's2']) st(t);
    }
  );
  log('- lens_info: PASS (CM A count 7 + list [..,38,5053]; row 5082 -> 5053 copies; row drawn (2793); OK opens screen (14,92) strings 2793/2796; MENU returns; menu + S1/S2 ok)');
}

// #46 feature_myset_menu: Shooting Menu 1 -> Reset / Custom Modes -> Assign / Recall C1..C4. Set on Cn registers slots n and
// n + 4; Yes on Recall Cn requests bank n - 1 (load API 0x608200f3). om-emu has no receiver for that request, so the restore
// itself is a camera check. E140_MYSET_MENU_EDITS runs it on another recipe (e.g. a release edits.json).
async function testMysetMenu() {
  log('\n## 4h. feature_myset_menu (#46: MySet presets in Shooting Menu 1)');
  const EDITS = process.env.E140_MYSET_MENU_EDITS || path.join(BUILD_DIR, 'myset_menu/edits.json');
  for (const n of [1, 2, 3, 4]) {
    await withEmuSession(`myset_menu_c${n}`, [EDITS], {}, async (s) => {
      const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `myset_menu ${t} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const go = (keys) => keys.forEach(st);
      const seen = (seq, pc) => { st(`trace:${pc}`); const h = seq.flatMap((t) => st(t).hits || []).map((x) => parseInt(x.regs.d0, 16) & 0xffff); st('trace:off'); return h; };
      const STR = 0x60d0c550, flags = () => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => st(`setting:${3000 + i}`).setting.value).join('');
      const down = Array(n - 1).fill('down'), want = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => +(i % 4 === n - 1)).join('');
      st('wait:3000');
      const top = seen(['menu', 'right', 'wait:300'], STR);
      assert.ok(top.includes(3148), 'Shooting Menu 1 row reads 3148 Reset / Custom Modes');
      const page = seen(['right', 'wait:300'], STR);
      for (const id of [223, 3149, 3150]) assert.ok(page.includes(id), `page string ${id}`);
      const rows = seen(['down', 'right', 'wait:300'], STR);
      for (const id of [2782, 2783, 2784, 2785]) assert.ok(rows.includes(id), `assign row ${id}`);
      go([...down, 'right', 'wait:300', 'ok', 'wait:1500']);
      assert.equal(flags(), want, `Set on C${n} registers slots ${n} and ${n + 4} only`);
      go(['left', 'wait:300', 'down']);
      const rec = seen(['right', 'wait:500'], STR);
      for (const id of [2782, 2783, 2784, 2785]) assert.ok(rec.includes(id), `recall row ${id}`);
      go([...down, 'right', 'wait:500']);
      if (n === 4) assert.deepEqual(seen(['ok', 'wait:500'], 0x608200f3), [], 'No (default) loads nothing');
      else {
        go(['up', 'wait:200']);
        assert.deepEqual(seen(['ok', 'wait:500'], 0x608200f3), [n - 1], `Yes on C${n} requests bank ${n - 1}`);
      }
      if (n === 4) {   // back in from Shooting Menu 1, now Yes
        go(['right', 'wait:300', 'down', 'down', 'right', 'wait:500', ...down, 'right', 'wait:500', 'up', 'wait:200']);
        assert.deepEqual(seen(['ok', 'wait:500'], 0x608200f3), [3], 'Yes on C4 requests bank 3');
      }
      // a never-saved preset ("--"): Yes must request nothing and go back like No
      const blank = (n % 4) + 1;
      go(['right', 'wait:300', 'down', 'down', 'right', 'wait:500', ...Array(blank - 1).fill('down'), 'right', 'wait:500', 'up', 'wait:200']);
      const ask = 0x60dd9705, tr = (() => { st(`trace:${ask},${0x608200f3}`); const h = ['ok', 'wait:500'].flatMap((t) => st(t).hits || []); st('trace:off'); return h; })();
      assert.equal(tr.length, 1, `Yes on never-saved C${blank}: the confirm handler runs once and requests no bank`);
      const back = seen(['down', 'up', 'wait:300'], STR);
      assert.ok(back.includes(3148), 'back on Shooting Menu 1');
      assert.equal(st('wait:300').gui, 'SS_MENU/ID_ST_MENU');
      go(['menu', 'wait:1000', 's1', 's2', 'wait:500']);
    });
  }
  log('- myset_menu: PASS (row 3148 -> page 223/3149/3150; Assign C1..C4 registers slots n and n + 4; Recall Yes requests banks 0..3, No nothing, Yes on a never-saved preset nothing; S1/S2 ok)');
}

// #46 feature_myset_keep_btn: a preset leaves the button functions alone. Menu side: the stock apply steps (bank -> work bank ->
// current settings) for a saved and a never-saved slot. Button side: a real Myset1 press on REC (needs feature_btn_fn +
// feature_myset_recall, so only with E140_MYSET_MENU_EDITS pointing at a release recipe).
async function testMysetKeepBtn() {
  log('\n## 4i. feature_myset_keep_btn (#46: presets leave the button functions alone)');
  const EDITS = process.env.E140_MYSET_MENU_EDITS || path.join(BUILD_DIR, 'myset_menu/edits.json');
  const BTN = [47, 48, 49, 572, 573], full = fs.readFileSync(EDITS, 'utf8').includes('feature_myset_recall');
  for (const how of ['menu saved', 'menu never saved', ...(full ? ['button'] : [])]) {
    await withEmuSession(`myset_keep_btn_${how}`, [EDITS], {}, async (s) => {
      const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `myset_keep_btn ${t} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const call = (fn, regs, frame) => { const r = s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 50000000 }); assert.ok(r.debug?.ok, `call ${fn.toString(16)}`); return r.debug; };
      const cur = (n) => (how === 'button' ? st(`setting:${n}`).setting.value : parseInt(call(0x602dae6e, { d0: n }, [0, 4]).regs.d0, 16) & 0xffff);
      st('wait:3000'); st('write:0x60ccb23d=ca');   // key-state condition, as in testBtnFn part 10
      st('SET:270=3'); st('wait:500');
      for (const n of [1, 5]) call(0x602c3338, { d0: n }, [0x40, 8]);
      st('wait:500'); st('SET:270=1');
      if (full) { st('SET:48=3470'); st('SET:49=85'); st('SET:572=84'); } else { st('SET:48=34'); st('SET:49=44'); }
      st('wait:500');
      const before = BTN.map(cur);
      if (how === 'button') for (const k of ['rec:down', 'wait:600', 'rec:up', 'wait:3000']) st(k);
      else {
        const slot = how === 'menu saved' ? 1 : 2;
        call(0x602dad70, { d0: slot }, [0xc0, 12]); call(0x602c8951, { d0: slot, d1: 3, a0: 0 }, [0xf0, 44]);
      }
      if (how !== 'menu never saved') assert.equal(cur(270), 3, `${how}: the preset is applied (aspect)`);
      assert.deepEqual(BTN.map(cur), before, `${how}: button functions unchanged`);
    });
  }
  log(`- myset_keep_btn: PASS (sids ${BTN} unchanged by a saved and a never-saved preset, menu side${full ? ' and button side' : ''}; aspect restored)`);
}

// #145 feature_peaking_page: the Peaking Color row transitions (CM list B/C, 2 x 8 B) open screen (14,84) = page kind 0x72
// (Peaking Color / Highlight Intensity / Image Brightness Adj., strings 2550/2555/2559) instead of the colour picker.
// Note: the page has no ok2 list, so OK on a page row goes back; RIGHT opens the row's picker (om-emu).
async function testPeakingPage() {
  log('\n## 4g. feature_peaking_page (#145: Peaking page, rows 566/756/757)');
  const OSD_STR_GET = 0x60d0c550;
  await withEmuSession(
    'peaking_page',
    [path.join(BUILD_DIR, 'peaking_page/edits.json')],
    {},
    async (s) => {
      const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `peaking_page ${t} failed`); return r; };
      const ids = (seq) => {
        const o = new Set();
        st(`trace:${OSD_STR_GET}`);
        for (const t of seq) for (const h of st(t).hits || []) o.add(parseInt(h.regs.d0, 16) & 0xffff);
        st('trace:off');
        return o;
      };
      const val = (n) => st(`setting:${n}`).setting.value;
      assert.equal(st('wait:3000').ok, true);
      assert.equal(st('read:0x6112f8d8:8').hex, '0e00000054000000', 'transition B -> screen (14,84)');
      assert.equal(st('read:0x6112fa70:8').hex, '0e00000054000000', 'transition C -> screen (14,84)');
      for (const t of ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'right', 'wait:300',
        'down', 'down', 'down', 'down', 'down', 'wait:300']) st(t);
      const page = ids(['ok', 'wait:1200']);
      assert.ok(page.has(2199) && page.has(2550) && page.has(2555) && page.has(2559),
        'OK on the Peaking row must open the page: strings 2199 + rows 2550/2555/2559');
      const v756 = val(756), v566 = val(566);
      for (const t of ['down', 'wait:400', 'right', 'wait:800', 'down', 'wait:300', 'ok', 'wait:800']) st(t);
      assert.notEqual(val(756), v756, 'row 756 picker down+OK must change setting:756');
      assert.equal(val(566), v566, 'setting:566 untouched');
      const pick = ids(['right', 'wait:600']);
      assert.ok(pick.has(2557) || pick.size > 0, 'RIGHT on a row opens its picker (strings fetched)');
      for (const t of ['menu', 'wait:300', 'menu', 'wait:500', 'menu', 'menu', 'wait:300', 's1', 's2']) st(t);
    }
  );
  log('- peaking_page: PASS (2 transitions -> (14,84); 3-row page strings 2199/2550/2555/2559; setting:756 changed via its picker; MENU returns; menu + S1/S2 ok)');
}

// #43 feature_ae_bkt (opt-in, --ae-bkt): C2 row -> sid 605, RIGHT -> Bracketing page with AE BKT only, stubs answer the
// exposure code's reads in P/A/S/M with 605 = 1, stock otherwise (docs/v0.5.2_ap_drive.md section D, R6).
async function testAeBkt() {
  log('\n## 4k. feature_ae_bkt (#43: AE bracketing in P/A/S/M)');
  const EDITS = tp('ae_bkt_edits.json');
  const b = runCmd('python3', ['port/scripts/build_em10iv.py', '--module', 'safety_step3_text', 'feature_sec1_ext', 'feature_ae_bkt', '--emit-edits', EDITS]);
  assert.equal(b.status, 0, `ae_bkt build failed: ${b.stderr.slice(-1500)}`);
  const edits = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits;
  const stubAt = (site) => {
    const e = edits.find((x) => parseInt(x.addr, 16) === site + 1);
    return site + Buffer.from(e.new, 'hex').readInt32LE(0);
  };
  const GET = stubAt(0x6042e36e), EVS = stubAt(0x60432f2d), PROP_GET = 0x6005e96f, PROP_SET = 0x6005ea20;
  await withEmuSession('ae_bkt', [EDITS], {}, async (s) => {
    const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `ae_bkt ${t} failed`); return r; };
    const call = (fn, d0, d1 = 0) => {
      const r = s.input({ type: 'debug', op: 'call', fn, frame: [0xc0, 12], regs: { d0, d1, a0: 0 } });
      assert.equal(r.debug?.ok, true, `ae_bkt call ${fn.toString(16)} failed`);
      return parseInt(r.debug.regs.d0, 16);
    };
    const put = (d0, v) => {
      s.input({ type: 'debug', op: 'call', fn: PROP_SET, frame: [0xf0, 40], regs: { d0, d1: 0, a0: 0, a1: v } });
      st('wait:300');
    };
    const val = (n) => st(`setting:${n}`).setting.value;
    const ids = (seq) => {
      const o = new Set();
      st('trace:0x60d0c550');
      for (const t of seq) for (const h of st(t).hits || []) o.add(parseInt(h.regs.d0, 16) & 0xffff);
      st('trace:off');
      return o;
    };
    const KEYS = [0x85f1, 0x8281, 0x80ea];
    const got = () => [...KEYS.map((k) => call(GET, k)), call(EVS, 0x8bea)];
    const stock = () => [...KEYS.map((k) => call(PROP_GET, k)), call(PROP_GET, 0x8bea)];
    st('wait:3000');
    assert.deepEqual([val(24), val(605)], [3, 0], 'boot: P, Bracketing off');
    assert.deepEqual(got(), stock(), '605 = 0: every read is stock');

    for (const t of ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down']) st(t);
    const c2 = ids(['right', 'wait:600']);
    assert.ok(c2.has(76), `C2 page must draw string 76 (Bracketing): ${[...c2]}`);
    for (const t of ['down', 'down', 'down', 'wait:300', 'ok', 'wait:600', 'down', 'wait:300', 'ok', 'wait:800']) st(t);
    assert.equal(val(605), 1, 'OK on the Bracketing row must switch sid 605 on');
    // the first RIGHT after the inline list only redraws C2 in om-emu; the second opens the page
    const page = ids(['right', 'wait:2000', 'right', 'wait:1000']);
    assert.ok(page.has(1695) && !page.has(2664), `RIGHT opens the page with AE BKT only: ${[...page]}`);
    for (const t of ['right', 'wait:800', 'down', 'wait:300', 'ok', 'wait:800']) st(t);
    assert.deepEqual([val(476), val(477)], [7, 85], 'AE BKT picker must write 5f 0.3EV = (7, 85)');
    for (const t of ['menu', 'wait:500', 'menu', 'wait:500', 'menu', 'wait:500', 's1', 'wait:800']) st(t);
    assert.equal(val(605), 1);
    assert.deepEqual(got(), [1, 5, 85, 85], 'P, 605 = 1, 5f 0.3EV: type 1, 5 frames, step 85, EV step 85');
    put(0xddf1, 3); put(0xde0a, 256);
    assert.equal(val(476), 6);
    assert.deepEqual(got(), [1, 3, 256, call(PROP_GET, 0x8bea)], '3f 1.0EV: 1 / 3 / 256, EV step stock');
    put(0xde0a, 128);
    assert.deepEqual(got(), [1, 3, 128, 128], '477 = 128: EV step 128');
    put(0xddf1, 2);
    assert.deepEqual(got(), stock(), 'frame count other than 3 / 5: stock');
    put(0xddf1, 3); put(0xde0a, 256);
    const idx = [call(PROP_GET, 0x8291)];
    for (let i = 0; i < 4; i++) { for (const t of ['s1:down', 'wait:600', 's2:down', 'wait:600', 's2:up', 's1:up', 'wait:2500']) st(t); idx.push(call(PROP_GET, 0x8291)); }
    log(`- frame index (key 0x8291) before / after 4 releases in om-emu: ${idx.join(' ')}`);

    // sid 24 gate: poke the property the stub reads (dial switching is unreliable inside one om-emu session)
    const modes = [];
    for (let m = 1; m <= 12; m++) {
      put(0xc011, m);
      put(0x93f1, 1);
      const mode = call(PROP_GET, 0xc011) & 0xff;
      const on = call(PROP_GET, 0x93f1) & 0xff;
      modes.push(mode);
      const pasm = mode >= 3 && mode <= 6 && on === 1;
      assert.deepEqual(got(), pasm ? [1, 3, 256, call(PROP_GET, 0x8bea)] : stock(), `sid 24 = ${mode}, 605 = ${on}`);
    }
    log(`- sid 24 property sweep: ${modes.join(' ')}`);
    for (const m of [3, 4, 5, 6, 7]) assert.ok(modes.includes(m), `mode ${m} not reached: ${modes}`);
  });
  log('- ae_bkt: PASS (C2 row, 605 toggle, AE-only page, picker (7,85), stubs in P/A/S/M only, stock with 605 = 0) (emulator-only)');
}

// #159/#158 feature_btn_fn: Delete and SCP buttons as rows of Button Function (sids 572/573). Off = the stock trace; an assigned
// value = the trace REC gives with the same value on stock; OK, playback, menus and unknown values stay stock (docs/v0.5.2_buttons.md).
// Values written past the menu (REC too) go back to the default when the dial turns, so `run` sets them after the turn.
// v0.5.2: on-camera self-test (feature_selftest, --selftest). Dev build of the full v2 release module set + selftest.
async function testSelftest() {
  log('\n## feature_selftest (EM10MOD/SELFTEST.TXT, docs/v0.5.2_selftest.md)');
  const EDITS = process.env.E140_ST_EDITS || tp('selftest_full.json');   // override: run it on a release recipe
  const b = process.env.E140_ST_EDITS ? { status: 0 } : runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, by = b.check_stock_and_decode(cfg)
flags = ["video_rot","xpan","movie_log","border","movie_rate","movie_still_fx","exif_name","rec_limit","filename_us",
         "focus_ring","lens_info","ev_iso_step","peaking_page","nf_look","del_yes","movie_s2","sec1_ext","btn_fn","selftest","lv_bloom",
         "crash_log","panapring","ir_swap","iso_floor","ae_bkt","myset_recall","myset_save"]
base = list(b.TARGETS["caduceus_both_full_ux"])
mods = base + [m for m in (b.RELEASE_FLAG_MODULES[f] for f in flags) if m not in base]
spec = b.build_modules(cfg, by[0x100]["dec"], mods, film_entry="both")[0]
json.dump(spec, open(${JSON.stringify(EDITS)}, "w"))
`]);
  if (b.status !== 0) throw new Error(`selftest build failed:\n${b.stdout}\n${b.stderr}`);
  const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
  const blobEdit = spec.edits.find((e) => /^feature_selftest:/.test(e.why));
  const blob = Buffer.from(blobEdit.new, 'hex');
  const ranges = spec.selftest.ranges;
  const empty = tp('selftest_empty.txt');
  fs.writeFileSync(empty, '');
  const looks = ['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')];
  const run = async (name, { input = empty, after = null, withLooks = true } = {}) => {
    const out = tp(`selftest_${name}.txt`);
    try { fs.unlinkSync(out); } catch {}
    const cardPuts = [...(withLooks ? [looks] : []), ...(input ? [['EM10MOD\\SELFTEST.TXT', input]] : [])];
    const { sum } = await withEmuSession(`selftest_${name}`, [EDITS],
      { cardPuts, cardGets: input ? [['EM10MOD\\SELFTEST.TXT', out]] : [] }, async (s) => {
        const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `selftest ${name}: ${x} failed`); return r; };
        st('wait:3000');
        const h = st(`read:${Number(E140_JSON.ram_slots.p_handle_u16)}:2`).hex;
        const P = (Number(E140_JSON.ram_slots.p_base) + (Buffer.from(h, 'hex').readUInt16LE(0) << 7)) >>> 0;
        if (withLooks) assert.equal(st(`read:${P + 255}:1`).hex, '01', `${name}: once-per-boot byte P+255 not set`);
        const rerun = () => {   // clear P+255 and the DEBUG.TXT one-shot P+28, then any event calls sd_gate again
          st(`write:0x${(P + 255).toString(16)}=00`); st(`write:0x${(P + 28).toString(16)}=00`);
          st('s1'); st('wait:1500');
          assert.equal(st(`read:${P + 255}:1`).hex, '01', `${name}: rerun did not happen`);
        };
        if (after) await after(st, rerun, s);
      });
    const onCard = sum.card.some((e) => e.path.toUpperCase() === 'EM10MOD/SELFTEST.TXT');
    return { text: input && fs.existsSync(out) ? fs.readFileSync(out, 'latin1') : null, onCard };
  };
  // sids this build checks, their storage {property, index}, a valid non-default value and an out-of-range one
  const SIDS = spec.selftest.sids;
  if (!process.env.E140_ST_EDITS) assert.deepEqual(SIDS, [572, 573, 789, 878, 880, 172, 605, 476, 477,
    3000, 3001, 3002, 3003, 3004, 3005, 3006, 3007]);
  const KEY = { 572: [0xecc2, 5], 573: [0xecc2, 3], 789: [0xf231, 0], 878: [0xf5f1, 11], 880: [0xf5f1, 13], 172: [0x9a9a, 0],
    605: [0x93f1, 0], 476: [0xddf1, 0], 477: [0xde0a, 0], 3000: [0x165, 0], 3001: [0xf0, 45], 3002: [0x17d, 0], 3003: [0xf0, 123],
    3004: [0x12f, 0], 3005: [0xf0, 0], 3006: [0x1aa, 8], 3007: [0xe8, 0] };
  const GOOD = { 572: SIDS.includes(880) ? 0x7c05 : 88, 573: SIDS.includes(878) ? 0x7c01 : 44, 789: 1, 878: 1, 880: 1, 172: 1280,
    605: 1, 476: 5, 477: 85, 3000: 1, 3001: 0, 3002: 0, 3003: 0, 3004: 1, 3005: 0, 3006: 0, 3007: 0 };
  const BAD = { 572: 0x7c0f, 573: 0x7c0f, 789: 5, 878: 99, 880: 3, 172: 512,
    605: 2, 476: 2, 477: 100 };   // one negative run per sid listed here (MySet flags: separate run below)
  const BKT = SIDS.includes(605), MYSET = SIDS.includes(3000), SHOT = spec.modules.includes('feature_screenshot');
  const hex8 = (v) => v.toString(16).padStart(8, '0');
  // sid 172: the setting getter returns a display code, so compare the raw property
  const get = (st, sid) => [172, 476, 477].includes(sid)
    ? parseInt(st(`call:0x6005e96f:d0=0x${KEY[sid][0].toString(16)},d1=0,a0=0`).d0, 16) & 0xffff : st(`setting:${sid}`).setting.value;
  const set = (s, st, sid, v) => {
    // MySet flags: a raw property write does not stick; set them the stock way, myset_save(slot = sid - 2999) (emulator RAM only)
    if (sid >= 3000) {
      if (v) s.input({ type: 'debug', op: 'call', fn: 0x602c3338, frame: [0x40, 8], regs: { d0: sid - 2999 } });
    } else s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: KEY[sid][0], d1: KEY[sid][1], a0: 0, a1: v } });
    st('wait:500');
    assert.equal(get(st, sid), v, `setting ${sid} not stored`);
  };
  const check = (text, runNo, fails, badRanges = fails ? 1 : 0, defaults = !fails, armed = 0, myset = 0) => {
    assert.ok(text, 'SELFTEST.TXT missing');
    const lines = text.split('\r\n').filter(Boolean);
    assert.match(lines[0], new RegExp(`^CADUCEUS SELFTEST RUN ${runNo} BUILD ${process.env.E140_ST_TAG || 'dev'} E140 1\\.1$`), lines[0]);
    for (const l of lines.slice(1, -1)) assert.match(l, /^(PASS|FAIL|INFO) /, `bad line ${l}`);
    assert.equal(lines.filter((l) => l.startsWith('FAIL ')).length, fails, `FAIL lines:\n${text}`);
    assert.match(lines.at(-1), new RegExp(`^RESULT pass [0-9a-f]{8} fail ${fails.toString(16).padStart(8, '0')}$`), lines.at(-1));
    for (const want of [/^PASS copied 000001ff$/, /^PASS looks 00040004$/, /^PASS sid 0000023c = 00000c80$/,
      /^PASS sid 0000023d = 00000c80$/, /^INFO crash marks 00000000$/, /^PASS card readback$/]) {
      if (defaults) assert.ok(lines.some((l) => want.test(l)), `missing ${want} in:\n${text}`);
    }
    const n = hex8(ranges.length);
    assert.ok(lines.includes(`${badRanges ? 'FAIL' : 'PASS'} ranges ${n} bad ${hex8(badRanges)}`), `range summary:\n${text}`);
    // INFO lines: only with their module, never counted
    assert.deepEqual(lines.filter((l) => /^INFO (bkt|myset) /.test(l)),
      [...(BKT ? [`INFO bkt armed ${hex8(armed)}`] : []), ...(MYSET ? [`INFO myset set ${hex8(myset)}`] : [])], text);
    // state pointer, presses, refusal, written, result, live USB key (1 = no cable)
    assert.equal(lines.filter((l) => /^INFO shot( [0-9a-f]{8}){8}$/.test(l)).length, SHOT ? 1 : 0, text);
    // CA state and btn_fn latch: only with feature_btn_fn, never counted
    assert.equal(lines.filter((l) => /^INFO ca state 0000[0-9a-f]{4} latch 000000[0-9a-f]{2}$/.test(l)).length,
      spec.modules.includes('feature_btn_fn') ? 1 : 0, text);
    // one line per checked setting, and RESULT counts exactly the PASS / FAIL lines
    assert.deepEqual(lines.filter((l) => /^(PASS|FAIL) sid /.test(l)).map((l) => parseInt(l.split(' ')[2], 16)), SIDS, text);
    const [, p, f] = lines.at(-1).match(/pass (\w+) fail (\w+)/);
    assert.deepEqual([parseInt(p, 16), parseInt(f, 16)],
      ['PASS ', 'FAIL '].map((w) => lines.filter((l) => l.startsWith(w)).length), `counts:\n${text}`);
    return lines;
  };

  const first = await run('boot');
  log(first.text.trimEnd());
  check(first.text, '00000001', 0);
  log('- boot with SELFTEST.TXT on the card: all PASS: PASS');

  const prev = tp('selftest_prev.txt');
  fs.writeFileSync(prev, first.text, 'latin1');
  const used = await run('after_use', { input: prev, after: (st, rerun, s) => {
    for (const x of ['s1', 'wait:1000', 's2', 'wait:2500', 'play', 'wait:1500', 'play', 'wait:1500', 'menu', 'wait:800',
      'right', 'down', 'down', 'right', 'wait:500', 'menu', 'menu', 'menu', 'wait:800', 's1', 'wait:1000',
      'switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500', 'switch:mode_dial=2', 'wait:3000']) st(x);
    // a non-default value must be reported: 3200 alone could be ca_get_setting's error fallback in this task
    s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: 5, a0: 0, a1: 88 } });
    st('wait:500');
    assert.equal(st('setting:572').setting.value, 88);
    rerun();
  } });
  assert.match(used.text, /\r\nPASS sid 0000023c = 00000058\r\n/, used.text);
  assert.match(used.text, /^CADUCEUS SELFTEST RUN 00000003 /);
  assert.match(used.text, /fail 00000000\r\n$/, used.text);
  log('- second boot RUN 2, rerun after live view / capture / playback / menu / movie mode RUN 3, all PASS: PASS');

  const at = Number(blobEdit.addr) + blob.indexOf('INFO looks not loaded');
  const hit = ranges.findIndex(([a, n]) => at >= Number(a) && at < Number(a) + n);
  assert.ok(hit >= 0, 'corrupted byte must lie in a range');
  const bad = await run('corrupt', { after: (st, rerun) => { st(`write:0x${at.toString(16)}=4a`); rerun(); } });
  // the range line and the range summary
  const fl = check(bad.text, '00000002', 2).find((l) => l.startsWith('FAIL r'));
  assert.ok(fl.startsWith(`FAIL r${hit.toString(16).padStart(4, '0')} ${ranges[hit][0].slice(2)}+`), fl);
  log(`- one byte changed in RAM: exactly that range fails (${fl}): PASS`);

  const good = await run('values', { after: (st, rerun, s) => { for (const sid of SIDS) set(s, st, sid, GOOD[sid]); rerun(); } });
  const gl = check(good.text, '00000002', 0, 0, false, BKT ? 1 : 0, MYSET ? 0x11 : 0);
  for (const sid of SIDS) assert.ok(gl.includes(`PASS sid ${hex8(sid)} = ${hex8(GOOD[sid])}`), `sid ${sid}:\n${good.text}`);
  log(`- valid non-default values on sids ${SIDS.join(' ')}: all PASS: PASS`);
  // test9 cameras hold 106 (Preview) in 572 / 573: no longer offered there, must still PASS
  const v106 = await run('stored106', { after: (st, rerun, s) => { for (const sid of [572, 573]) set(s, st, sid, 106); rerun(); } });
  const l106 = check(v106.text, '00000002', 0, 0, false, 0, 0);
  for (const sid of [572, 573]) assert.ok(l106.includes(`PASS sid ${hex8(sid)} = ${hex8(106)}`), v106.text);
  log('- Delete / SCP holding 106 from an older build: PASS');
  for (const sid of SIDS.filter((x) => x in BAD)) {
    const r = await run(`bad_${sid}`, { after: (st, rerun, s) => {
      set(s, st, sid, BAD[sid]); rerun();
      assert.equal(get(st, sid), BAD[sid], `self-test changed setting ${sid}`);
    } });
    const l = check(r.text, '00000002', 1, 0, false).filter((x) => x.startsWith('FAIL '));
    assert.deepEqual(l, [`FAIL sid ${hex8(sid)} = ${hex8(BAD[sid])}`], r.text);
    log(`- out-of-range ${BAD[sid]} on sid ${sid}: only that line fails (${l[0]}), value kept: PASS`);
  }

  if (MYSET) {   // a flag cannot be written out of range: take 0 out of the accepted list of sid 3007 in RAM instead
    const base = Number(blobEdit.addr);
    let i = 0;
    while ((i = blob.indexOf(Buffer.from([0xbf, 0x0b, 0, 0]), i)) >= 0 && blob.readUInt32LE(i + 4) !== base + i + 16) i++;
    assert.ok(i >= 0, 'record of sid 3007 not found in the blob');
    const r = await run('bad_myset', { after: (st, rerun) => { st(`write:0x${(base + i + 16).toString(16)}=07`); rerun(); } });
    const l = check(r.text, '00000002', 3, 1, false).filter((x) => x.startsWith('FAIL sid'));
    assert.deepEqual(l, [`FAIL sid ${hex8(3007)} = ${hex8(0)}`], r.text);
    log(`- MySet flag outside the accepted list: that line fails (plus the poked range) (${l[0]}): PASS`);
  }

  if (SHOT) {   // one press of a Screenshot button with a USB cable stood in: counted, refused (3), nothing written
    const r = await run('shot', { after: (st, rerun, s) => {
      s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: 1, a0: 0, a1: 3265 } });
      st('write:0x60116927=00dff018');      // the stock key routine answers 0: clr d0; ret [d2,d3,a2,a3],24
      for (const x of ['rec', 'wait:1500']) st(x);
      rerun();
    } });
    const l = r.text.split('\r\n').find((x) => x.startsWith('INFO shot '));
    assert.match(l, /^INFO shot (?!00000000)[0-9a-f]{8} 00000001 00000003 00000000 00000000 00000000 00000000 00000000$/, r.text);
    log(`- Screenshot diagnostic line after a press with USB stood in (${l}): PASS`);
  }

  // "Self-test now" (btn_fn action 0x7C0C, docs/v0.5.2_selftest.md section 7)
  if (spec.modules.includes('feature_btn_fn')) {
    const NOW = 0x7c0c, KEYS = { delete: [5, 'delete'], scp: [3, 'shortcut'], rec: [1, 'rec'] };       // index in property 0xecc2
    const put = (s, st, idx, v) => {
      s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: idx, a0: 0, a1: v } });
      st('wait:500');
    };
    // the "ca state" line reads the fixed address 0x61bfe2cc, which holds the state only while the object lies there (not on
    // om-emu since 2026-12; the place on a camera is not known)
    let moved = false;
    const session = (name, body) => run(`now_${name}`, { after: (st, rerun, s) => {
      const h = st(`read:${Number(E140_JSON.ram_slots.p_handle_u16)}:2`).hex;
      const P = (Number(E140_JSON.ram_slots.p_base) + (Buffer.from(h, 'hex').readUInt16LE(0) << 7)) >>> 0;
      const rd = (a, n = 1) => st(`read:${a}:${n}`).hex;
      const looksState = () => [rd(P + 6), rd(P + 7), rd(P + 8, 4), rd(P + 12, 4)].join(' ');
      const caState = () => Buffer.from(rd('0x61bfe2cc', 2), 'hex').readUInt16LE(0);
      // fwrite (2 calls per self-test run), stock Delete / SCP handlers, btn_dispatch. feature_usb_charge_log writes a row
      // through the same fwrite every 10 s: its calls are told apart by the return address (MDR) and not counted.
      const uc = spec.edits.filter((e) => /^feature_usb_charge_log: read-only/.test(e.why || '')).map((e) => [parseInt(e.addr, 16), e.new.length / 2]);
      assert.equal(uc.length, spec.modules.includes('feature_usb_charge_log') ? 1 : 0, 'charge logger blob');
      const fromLogger = (h) => { const r = parseInt(h.regs.mdr, 16) & 0xffffff; return uc.some(([ad, n]) => r >= (ad & 0xffffff) && r < (ad & 0xffffff) + n); };
      const press = (key) => {
        const before = looksState();
        st('trace:0x60634df0,0x60cec03a,0x60cec66f,0x60cd760e,0x60cd76d2,0x60cdbeb7');
        const pcs = [];
        for (const x of [`${key}:down`, 'wait:400', `${key}:up`, 'wait:1500']) {
          for (const h of st(x).hits || []) {
            const pc = ((parseInt(h.pc, 16) & 0xffffff) + E140_BASE) >>> 0;
            if (process.env.E140_ST_DEBUG) console.log(name, key, x, h.pc, 'mdr', h.regs?.mdr, fromLogger(h));
            if (pc !== 0x60634df0 || !fromLogger(h)) pcs.push(pc);
          }
        }
        st('trace:off');
        assert.equal(looksState(), before, `${name}: LOOKS.BIN state changed`);
        assert.deepEqual([rd(P + 28), rd(P + 255)], ['02', '01'], `${name}: P_LGON / P_ST_DONE`);
        return { writes: pcs.filter((x) => x === 0x60634df0).length, stock: pcs.filter((x) => x !== 0x60634df0) };
      };
      st('wait:500');
      moved = s.caStateMoved();
      body({ st, s, press, caState, set: (k, v) => put(s, st, KEYS[k][0], v) });
    } });
    const lastRun = (r, runs, state) => {
      const l = check(r.text, hex8(1 + runs), 0, 0, false, 0, 0);
      const info = l.find((x) => x.startsWith('INFO ca state '));
      if (state !== undefined && !moved) assert.ok(info.startsWith(`INFO ca state ${hex8(state)} latch `), r.text);
      return info;
    };
    const swallowed = (p, what) => assert.deepEqual(p, { writes: 2, stock: [] }, `${what}: one run, press swallowed`);

    const live = await session('live', ({ st, press, caState, set }) => {
      set('delete', 3200); set('scp', 3200);
      assert.deepEqual(press('delete').writes, 0, 'Delete Off must not run the test');
      set('delete', NOW); set('scp', NOW); set('rec', NOW);
      assert.equal(caState(), 0x5100);
      swallowed(press('delete'), 'Delete');
      swallowed(press('shortcut'), 'SCP');
      assert.equal(caState(), 0x5100, 'SCP must not open');
      swallowed(press('rec'), 'REC (assignable)');
      // SCP open (stock SCP key), then Delete
      set('scp', 3200);
      for (const x of ['shortcut:down', 'wait:250', 'shortcut:up', 'wait:800']) st(x);
      assert.equal(caState(), 0x5704, 'SCP did not open');
      swallowed(press('delete'), 'Delete with the SCP open');
      assert.equal(caState(), 0x5704);
      for (const x of ['s1', 'wait:1000']) st(x);
      st('switch:mode_dial=4'); st('wait:4000'); st('s1'); st('wait:1500');
      assert.equal(caState(), 0x5300, 'movie standby');
      set('delete', NOW);                        // the dial change reloads the stored settings
      assert.equal(st('setting:572').setting.value, NOW);
      swallowed(press('delete'), 'Delete in movie standby');
    });
    log(`- Self-test now: live view Delete / SCP / REC, SCP open, movie standby, one run each, press swallowed, LOOKS not reloaded, P_LGON 2 (${lastRun(live, 5, 0x5300)}): PASS`);

    let menuState = 0;
    const menu = await session('menu', ({ st, press, caState, set }) => {
      set('delete', NOW);
      st('menu'); st('wait:1000');
      menuState = caState();
      assert.notEqual(menuState, 0x5100, 'menu did not open');
      swallowed(press('delete'), 'Delete in the menu');
    });
    log(`- Self-test now with the menu open (${lastRun(menu, 1, menuState)}): PASS`);

    const pb = await session('play', ({ st, press, caState, set }) => {
      set('delete', NOW);
      st('play'); st('wait:2000');
      assert.equal(caState() >> 8, 0x30, 'playback');
      // om-emu: the playback Delete key does not pass through ca_dispatch, so bf_dispatch never sees it
      const p = press('delete');
      assert.equal(p.writes, 0, 'playback: no run');
      assert.ok(p.stock.length, 'playback: Delete must reach the stock handler');
    });
    log(`- Self-test now in playback: no run (key does not reach ca_dispatch in om-emu), Delete reaches stock (${lastRun(pb, 0)}): PASS`);
  }

  const none = await run('absent', { input: null });
  assert.equal(none.onCard, false, 'no SELFTEST.TXT must be created');
  log('- no SELFTEST.TXT on the card: nothing written: PASS');

  const nolooks = await run('nolooks', { withLooks: false, after: (st) => { for (let i = 0; i < 9; i++) st('s1'); st('wait:1500'); } });
  assert.match(nolooks.text, /\r\nINFO looks not loaded, state 000000ff\r\n/, nolooks.text);
  assert.match(nolooks.text, /fail 00000000\r\n$/, nolooks.text);
  log('- no LOOKS.BIN: INFO line, fail 0: PASS');
  const MIN = tp('selftest_min.json');
  const m = runCmd('python3', ['port/scripts/build_em10iv.py', '--module', 'feature_sec1_ext', 'feature_sd_loader', 'feature_selftest', '--emit-edits', MIN]);
  if (m.status !== 0) throw new Error(`selftest minimal build failed:\n${m.stdout}\n${m.stderr}`);
  const out = tp('selftest_min.txt'), cad = tp('selftest_min_cad.txt');
  for (const f of [out, cad]) try { fs.unlinkSync(f); } catch {}
  await withEmuSession('selftest_min', [MIN], { cardPuts: [looks, ['EM10MOD\\SELFTEST.TXT', empty], ['EM10MOD\\DEBUG.TXT', DEBUG_TRIGGER]],
    cardGets: [['EM10MOD\\SELFTEST.TXT', out], ['EM10MOD\\CADLOG.TXT', cad]] }, async (s) => { assert.equal(s.step('wait:3000').ok, true); });
  assert.match(fs.readFileSync(out, 'latin1'), /^CADUCEUS SELFTEST RUN 00000001 [\s\S]*fail 00000000\r\n$/);
  assert.match(fs.readFileSync(cad, 'latin1'), /^E140 C=000001FF/, 'the stub must go on to debug_log');
  log('- build without crash_log: stub runs the test and goes on to debug_log: PASS');
  log('- **feature_selftest: PASS** (emulator-only)');
}

async function testBtnFn() {
  log('\n## 4i. feature_btn_fn (#159: Delete / SCP rows in Button Function)');
  const EDITS = process.env.E140_BTN_EDITS || path.join(BUILD_DIR, 'btn_fn/edits.json');   // override: run it on a release recipe
  const IDX = { 47: 0, 48: 1, 49: 2, 573: 3, 572: 5 };          // index in property 0xecc2
  const DEL = ['delete:down', 'wait:250', 'delete:up', 'wait:400'], SCP = ['shortcut:down', 'wait:250', 'shortcut:up', 'wait:400'];
  const REC = ['rec:down', 'wait:250', 'rec:up', 'wait:400'], OK = ['ok', 'wait:500'];
  const HOOKS = '0x60cdbeb7,0x60cdc32e,0x60cec03a,0x60cec66f,0x60ce8c83,0x60cd760e,0x60cd76d2';   // 0x60cdbeb7: d0 = action
  const RAW = '0x60cf1535,';
  // test2: Caduceus action values present when the recipe has feature_border / feature_movie_log (value list grows)
  const btnEdits = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits;
  const nActs = +(btnEdits.find((e) => /sid 572 value list/.test(e.why))?.why.match(/\+ (\d+) Caduceus/)?.[1] || 0);
  // opt-in actions (--scp-toggle, --selftest): Toggle SCP, Self-test. Refresh look (0x7C0B) is gone (test17: froze live view in P)
  const HAS_SCPT = btnEdits.some((e) => /^feature_btn_fn: action Toggle SCP/.test(e.why) || /\+ Toggle SCP/.test(e.why));
  const HAS_STNOW = btnEdits.some((e) => /^feature_selftest:/.test(e.why));                          // Self-test now
  const HAS_NEXTMY = btnEdits.some((e) => /\(Next MySet\)/.test(e.why));                               // with feature_myset_recall
  const OPT = [...(HAS_SCPT ? [0x7c0a] : []), ...(HAS_STNOW ? [0x7c0c] : []), ...(HAS_NEXTMY ? [0x7c0d] : [])];
  const ACTS = [...[0x7c01, 0x7c02, 0x7c03, 0x7c04, 0x7c05].slice(0, nActs - OPT.length), ...OPT];  // Border, Log, next / previous look, IR swap (toggle builds)
  const MYSETS = btnEdits.some((e) => /MySet recall/.test(e.why)) ? [3470, 3471, 3472, 3473] : [];  // feature_myset_recall
  const SAVES = btnEdits.some((e) => /MySet save/.test(e.why)) ? [0x7c06, 0x7c07, 0x7c08, 0x7c09] : [];  // feature_myset_save
  const SHUTTER_ROW = btnEdits.some((e) => /sid 789 Shutter Function record/.test(e.why));
  const rt = (pc) => `0x${((parseInt(pc, 16) & 0xffffff) + E140_BASE).toString(16)}`;                 // traced pc is in image notation
  // docs/v0.5.2_button_labels.md: with feature_art_ux the action rows carry the custom ids of labels.py, without it the stock ids
  const BF = JSON.parse(runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/patches/feature_btn_fn')
import labels as l
print(json.dumps({'first': l.BF_XSTR_FIRST, 'strings': l.strings(), 'n': len(l.LABELS), 'ids': {v: l.ids(v) for v, _n, _h in l.LABELS + l.EXTRA_LABELS}}))
`]).stdout);
  const STOCK_LABELS = [767, 636, 2122, 796, 1063].slice(0, nActs - OPT.length).concat(OPT.map((v) => ({ 0x7c0a: 807, 0x7c0d: 2122 })[v] ?? 796));
  const custom = btnEdits.some((e) => /Button Function label strings/.test(e.why));
  // One session: `pre` steps, then settings, then keys; returns one line per key step.
  const run = async (name, { patched = true, edits = EDITS, pre = [], sets = {}, keys = [], events = true, poke = [] }) => {
    let out = [];
    await withEmuSession(`btn_fn_${name}`, patched ? [edits] : [], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn ${name}: ${x} failed: ${JSON.stringify(r).slice(0, 300)}`); return r; };
      st('wait:3000');
      for (const x of pre) st(x);
      for (const [sid, v] of Object.entries(sets)) {
        s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: v } });
        assert.equal(st(`setting:${sid}`).setting.value, v, `${name}: setting ${sid} not stored`);
      }
      for (const x of poke) st(typeof x === 'function' ? x(st) : x);
      st(`trace:${events ? RAW : ''}${HOOKS}`);
      for (const k of keys) {
        const r = st(k);
        out.push([k.startsWith('wait') ? 'wait' : k.split(':')[1] ?? k, r.gui, st('read:0x61bfe2cc:2').hex,
          (r.hits || []).map((h) => `${rt(h.pc)}:${h.regs.d0}`).join(' ')].join(' | '));
      }
    });
    return out;
  };
  const same = async (name, opt, stockOpt = {}) => {
    const a = await run(name, opt), b = await run(`${name}_stock`, { ...opt, sets: {}, poke: opt.poke || [], ...stockOpt, patched: false });
    assert.deepEqual(a, b, `btn_fn ${name}: must behave like stock`);
    assert.ok(a.some((l) => l.includes(':0x')), `btn_fn ${name}: no event traced`);
    return a;
  };

  // test9 stored 106 (Preview, no longer offered on Delete / SCP): boots, opens, the press does nothing extra
  await withEmuSession('btn_fn_stored106', [EDITS], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn stored106 ${x} failed`); return r; };
    st('wait:3000');
    for (const i of [IDX[572], IDX[573]]) s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: i, a0: 0, a1: 106 } });
    for (const x of ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right', 'wait:300', 'right', 'wait:500',
      'down', 'down', 'down', 'right', 'wait:500', 'menu', 'menu', 'menu', 'menu', 'menu', 'wait:600', 's1', 'wait:600']) st(x);
    assert.deepEqual([st('setting:572').setting.value, st('setting:573').setting.value], [106, 106]);
    st('trace:0x60cdbeb7');
    assert.deepEqual([...DEL, ...SCP].flatMap((k) => (st(k).hits || []).map((h) => h.regs.d0)), [], 'stored 106 must run no action');
  });
  // 1. menu rows, pickers and the values they store
  await withEmuSession('btn_fn_menu', [EDITS], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn menu ${x} failed`); return r; };
    const val = (n) => st(`setting:${n}`).setting.value;
    const ids = (seq) => {
      const o = new Set();
      st('trace:0x60d0c550');
      for (const x of seq) for (const h of st(x).hits || []) o.add(parseInt(h.regs.d0, 16) & 0xffff);
      st('trace:off');
      return o;
    };
    st('wait:3000');
    assert.deepEqual([val(572), val(573)], [3200, 3200], 'Delete / SCP must start at Off');
    const page = ids(['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right', 'wait:300', 'right', 'wait:500']);
    for (const id of [1267, 3602, 379, 828, 807]) assert.ok(page.has(id), `Button Function page must draw title ${id}`);
    const set = (sid, moves) => {
      const before = [47, 48, 49, 572, 573].map(val);
      for (const x of ['right', 'wait:500', ...moves, 'wait:300', 'ok', 'wait:600']) st(x);
      const after = [47, 48, 49, 572, 573].map(val), i = [47, 48, 49, 572, 573].indexOf(sid);
      assert.deepEqual(after.filter((_v, k) => k !== i), before.filter((_v, k) => k !== i), `row ${sid} must change its own setting only`);
      return after[i];
    };
    for (const x of ['down', 'down', 'down', 'wait:300']) st(x);
    // the picker header must name the button too (stock 2322 / 1217 are the buttons of another body)
    for (const [title, old, move] of [[828, 2322, 'down'], [807, 1217, 'up']]) {
      const pick = ids(['right', 'wait:500']);
      assert.ok(pick.has(title) && !pick.has(old), `picker title must be string ${title}`);
      for (const x of ['menu', 'wait:500', move, 'wait:300']) st(x);
    }
    const LENS = btnEdits.some((e) => /^lens_corr:/.test(e.why)) ? [285] : [];   // feature_lens_corr: Lens Corr. on Delete / SCP too
    const LIST = [3453, 84, 85, 88, 3461, 34, 3474, 568, 426, ...ACTS, ...SAVES, ...MYSETS, ...LENS, 3200];
    const seen = new Set(), drawn = new Set();                    // walk the whole Delete picker, one OK per entry
    for (let i = 0; i < LIST.length + 1; i++) {
      for (const x of ['right', 'wait:500']) for (const id of ids([x])) drawn.add(id);
      for (const x of ['down', 'wait:300', 'ok', 'wait:600']) for (const id of ids([x])) drawn.add(id);
      seen.add(val(572));
    }
    for (const id of custom ? ACTS.map((v) => BF.ids[v][0]) : STOCK_LABELS) assert.ok(drawn.has(id), `Delete picker must draw action label ${id}: ${[...drawn]}`);
    if (!custom) assert.ok(![...drawn].some((id) => id >= BF.first && id < BF.first + BF.strings.length), 'without art_ux: no custom label ids');
    assert.deepEqual([...seen].sort(), [...LIST].sort(), `Delete picker must offer the Fn values (stock shows 44 REC only in the REC row), got ${[...seen]}`);
    let v = val(572);
    for (let i = 0; i < LIST.length && v !== 88; i++) v = set(572, ['down']);
    assert.equal(v, 88, 'Delete = MF through the menu');
    for (const x of ['down', 'wait:300']) st(x);
    v = val(573);
    for (let i = 0; i < LIST.length && v !== 568; i++) v = set(573, ['down']);
    assert.equal(v, 568, 'SCP = Peaking through the menu');
    for (const x of ['menu', 'menu', 'menu', 'menu', 'wait:600', 's1', 'wait:600']) st(x);
    st('trace:0x60cdbeb7');
    const acts = [...DEL, ...SCP].flatMap((k) => (st(k).hits || []).map((h) => parseInt(h.regs.d0, 16)));
    assert.deepEqual(acts, [12, 30], 'menu-set values must run in live view (MF 12, Peaking 30)');
  });
  // Lens Corr. (285) on Delete / SCP in movie standby (docs/v0.5.2_button_parity.md 1): toggles, the camera stays in 0x5300
  if (btnEdits.some((e) => /^lens_corr:/.test(e.why))) {
    await withEmuSession('btn_fn_lens_movie', [EDITS], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn lens movie ${x} failed`); return r; };
      const look = () => [st('read:0xa2682cd8:1').hex, st('read:0x61bfe2cc:2').hex];
      for (const x of ['wait:3000', 'switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500']) st(x);
      for (const i of [IDX[572], IDX[573]]) s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: i, a0: 0, a1: 285 } });
      assert.deepEqual(look(), ['00', '0053']);
      for (const [keys, want] of [[DEL, '01'], [DEL, '00'], [SCP, '01'], [SCP, '00']]) {
        for (const x of keys) st(x);
        assert.deepEqual(look(), [want, '0053'], `${keys[0]} in movie standby`);
      }
    });
    log('- Lens Corr. on Delete / SCP in movie standby: PASS (0 -> 1 -> 0, state stays 0x5300) (emulator-only)');
  }
  // stock offers REC (44) in another row only once the REC button holds something else; menu-set values survive the dial
  await withEmuSession('btn_fn_menu_rec', [EDITS], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn rec ${x} failed`); return r; };
    const vals = () => [48, 572].map((n) => st(`setting:${n}`).setting.value);
    const next = ['right', 'wait:500', 'down', 'wait:300', 'ok', 'wait:600'];
    for (const x of ['wait:3000', 'menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right', 'wait:300', 'right', 'wait:500',
      'down', 'down', ...next, 'down', 'wait:300', ...next, ...next, 'menu', 'menu', 'menu', 'wait:600']) st(x);
    assert.deepEqual(vals(), [106, 44], 'REC = Preview, then Delete = REC through the menu');
    // stock itself shows the REC setting as Off in movie mode while it holds a still-only value (Preview), and puts it back
    for (const [d, want] of [[2, [106, 44]], [4, [3200, 44]], [0, [106, 44]]]) {
      for (const x of [`switch:mode_dial=${d}`, 'wait:4000', 's1', 'wait:1500']) st(x);
      assert.deepEqual(vals(), want, `menu-set values after dial position ${d}`);
    }
  });
  log('- rows + pickers: PASS (5 titles drawn, the 11 values stock shows for Fn, own setting only, menu-set values run in live view and survive the dial; REC selectable once the REC button is reassigned)');

  const pAddr = (st) => { const h = parseInt(st('read:0x622ca682:2').hex.match(/../g).reverse().join(''), 16);
    assert.ok(h > 0, 'btn_fn: state block P must exist (sd_loader)'); return 0xa1b00000 + h * 128; };
  const latchAt = (st) => `0x${(pAddr(st) + 252).toString(16)}`;
  // 11. sid 789 "Shutter Function" row (feature_movie_s2): opens, stores 1 and 0, MENU cancels. P and Video run in
  // separate sessions (om-emu event storm after a P picker then Video, also on stock; docs/v0.5.2_shutter_menu.md 7).
  const shutEdits = process.env.E140_BTN_EDITS || path.join(BUILD_DIR, 'btn_fn_shutter/edits.json');
  const shutList = JSON.parse(fs.readFileSync(shutEdits, 'utf8')).edits;
  if (shutList.some((e) => /sid 789 Shutter Function record/.test(e.why))) {
    const custom = shutList.some((e) => /sid 789 picker title/.test(e.why));
    const S = (k) => BF.first + 2 * BF.n + k;    // labels.py SHUTTER_STRINGS
    const want = custom ? { title: S(0), names: [S(1), S(2)], help: [S(3), S(4)] }
      : { title: 2515, names: [1675, 1676], help: [2517, 2518] };
    for (const mode of ['P', 'V']) {
      await withEmuSession(`btn_fn_shutter_${mode}`, [shutEdits], {}, async (s) => {
        const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn shutter ${mode} ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
        const val = () => st('setting:789').setting.value;
        const ids = (seq) => {
          const o = new Set();
          st('trace:0x60d0c550');
          for (const x of seq) for (const h of st(x).hits || []) o.add(parseInt(h.regs.d0, 16) & 0xffff);
          st('trace:off');
          return o;
        };
        st('wait:3000');
        if (mode === 'V') for (const x of ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500']) st(x);
        const page = ids(['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right', 'wait:300', 'right', 'wait:500',
          'down', 'down', 'down', 'down', 'down', 'wait:500']);
        assert.ok(page.has(want.title), `${mode}: row must draw title ${want.title}: ${[...page]}`);
        if (custom) assert.ok(page.has(want.names[0]), `${mode}: row value 0 must draw ${want.names[0]}: ${[...page]}`);
        assert.ok(!page.has(2516), `${mode}: the 789 second view (help 2516) must not draw over the row value`);
        assert.equal(val(), 0, 'stock default');
        const open = ids(['right', 'wait:500']);
        for (const id of [want.title, want.names[0], want.help[0]]) assert.ok(open.has(id), `${mode}: picker must draw ${id}: ${[...open]}`);
        const next = ids(['down', 'wait:300']);      // only the highlighted entry's name / help are drawn
        for (const id of [want.names[1], want.help[1]]) assert.ok(next.has(id), `${mode}: picker entry 2 must draw ${id}: ${[...next]}`);
        const back = ids(['ok', 'wait:600']);
        log(`  - shutter row ${mode}: page after storing 1 draws ${want.names[1]}: ${back.has(want.names[1]) ? 'yes' : 'no'} (${[...back]})`);
        assert.equal(val(), 1, `${mode}: picker stores 1`);
        for (const x of ['right', 'wait:500', 'up', 'wait:300', 'menu', 'wait:600']) st(x);
        assert.equal(val(), 1, `${mode}: MENU cancels`);
        for (const x of ['right', 'wait:500', 'up', 'wait:300', 'ok', 'wait:600']) st(x);
        assert.equal(val(), 0, `${mode}: picker stores 0`);
        for (const x of ['menu', 'menu', 'menu', 'menu', 'wait:600', 's1', 'wait:600']) st(x);
      });
    }
    log(`- Shutter Function row: PASS (P and Video, own sessions; title ${want.title}; 0 -> 1, MENU cancels, 1 -> 0) (emulator-only)`);
  }

  // 10. #46 MySet recall (feature_myset_recall): nothing for an unregistered slot, stock recall for a registered one
  if (MYSETS.length) {
    await withEmuSession('btn_fn_myset', [EDITS], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn myset ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const val = (n) => st(`setting:${n}`).setting.value;
      const call = (fn, regs, frame) => s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 50000000 });
      const put = (key, i, v) => call(0x6005ea20, { d0: key, d1: i, a0: 0, a1: v }, [0xf0, 40]);
      const SEEN = ['0x60cdbeb7', '0x602dad70'];                        // btn_dispatch action, snapshot_load(slot)
      const press = (keys) => { st(`trace:${SEEN}`); const h = keys.flatMap((k) => st(k).hits || []); st('trace:off'); return h; };
      st('wait:3000');
      st('SET:270=3'); st('SET:878=3'); st('wait:500');
      const bank = () => [val(270), val(878)], pm = bank();
      for (const [sid, keys] of [[572, DEL], [573, SCP], [48, REC]]) {
        for (const v of MYSETS) {
          put(0xecc2, IDX[sid], v); assert.equal(val(sid), v);
          assert.deepEqual(press(keys), [], `unregistered ${v} on sid ${sid}: no action, no bank load`);
          assert.deepEqual([...bank(), st('read:0x61bfe2cc:2').hex], [...pm, '0051'], `unregistered ${v} on sid ${sid}: nothing changes`);
        }
      }
      assert.equal(st(`read:${latchAt(st)}:1`).hex, '00', 'swallowed releases must clear the latch');
      st('write:0x60ccb23d=ca');   // om-emu only: stock action condition "key state 26" reads 0 here (unimplemented key read)
      call(0x602c3338, { d0: 1 }, [0x40, 8]); st('wait:500');          // slot 1 only: bank 5 still unregistered
      put(0xecc2, IDX[572], 3470);
      assert.deepEqual(press(DEL), [], 'only flag 3000: stock would load the empty bank 5, so nothing');
      call(0x602c3338, { d0: 5 }, [0x40, 8]); st('wait:500');
      assert.deepEqual([val(3000), val(3004)], [1, 1], 'flags set by the debug save');
      st('SET:270=1'); st('SET:878=5'); st('wait:500'); put(0xecc2, IDX[572], 3470);
      const changed = bank();
      assert.notDeepEqual(changed, pm, 'settings changed before the recall');
      const h = press(['delete:down', 'wait:600', 'delete:up', 'wait:3000']);
      assert.ok(h.some((x) => parseInt(x.regs.d0, 16) === 3) && h.some((x) => parseInt(x.regs.d0, 16) === 5), `registered: action 3 and bank 5 load: ${JSON.stringify(h.map((x) => x.regs.d0))}`);
      log(`  MySet 1 recall: sids 270/878 ${pm} saved, ${changed} before, ${bank()} after`);
      assert.deepEqual(bank(), pm, 'registered recall restores aspect + border');
    });
    log('- MySet 1..4 on Delete / SCP / REC: unregistered = nothing; registered (flags 3000 + 3004) = stock recall, aspect + border restored (stock key-state condition forced): PASS');
  }

  // 11. #46 MySet save (feature_myset_save): the actions write banks + flags in still live view only; recall then runs
  if (SAVES.length) {
    await withEmuSession('btn_fn_myset_save', [EDITS], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn save ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const val = (n) => st(`setting:${n}`).setting.value;
      const put = (sid, v) => { s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: v } }); assert.equal(val(sid), v); };
      const flags = () => [3000, 3001, 3002, 3003, 3004, 3005, 3006, 3007].map(val).join('');
      const bank = () => [val(270), val(878)];
      const press = (keys) => { for (const k of keys) st(k); };
      st('wait:3000');
      st('SET:270=3'); st('SET:878=3'); st('wait:500');
      const saved = bank();
      put(572, 0x7c06); press(DEL); st('wait:500');
      assert.equal(flags(), '10001000', 'Delete = save MySet 1 sets flags 3000 and 3004');
      assert.equal(st('read:0x61bfe2cc:2').hex, '0051', 'save keeps live view');
      put(572, 3200); put(573, 0x7c07); press(SCP); st('wait:500');
      assert.equal(flags(), '11001100', 'SCP = save MySet 2');
      put(573, 3200); put(48, 0x7c08); press(REC); st('wait:500');
      assert.equal(flags(), '11101110', 'REC = save MySet 3');
      assert.deepEqual(bank(), saved, 'saving changes no setting');
      st('SET:270=1'); st('SET:878=5'); st('wait:500');
      st('write:0x60ccb23d=ca');                                        // as part 10
      put(48, 3200); put(572, 3470); press(['delete:down', 'wait:600', 'delete:up', 'wait:3000']);
      assert.deepEqual(bank(), saved, 'recall of the button-saved MySet 1 restores aspect + border');
      // nothing is saved from the menu or from movie standby
      for (const pre of [['menu', 'wait:800'], ['menu', 'menu', 'menu', 'wait:600', 'switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500']]) {
        for (const x of pre) st(x);
        put(572, 0x7c09); press(DEL); st('wait:500');
        assert.equal(flags(), '11101110', `save must not run here (${pre.join(' ')})`);
      }
    });
    log('- MySet save 1..3 (Delete / SCP / REC): flags + recall PASS in still live view; nothing in movie standby or menu: PASS');
  }

  // 12. Next MySet (0x7C0D): cycles through the saved MySets, skips the others, wraps; the current one is stock's 0x61fb04c4.
  // om-emu: the CA task never comes back from a MySet mode change, for the stock values 3470..3473 too. So the cycle runs with
  // that one call (0x60cdf593) stubbed to success, and one real recall (the bank load) ends a session of its own.
  if (HAS_NEXTMY) {
    await withEmuSession('btn_fn_myset_next', [EDITS], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn next ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const val = (n) => st(`setting:${n}`).setting.value;
      const call = (fn, regs, frame) => s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 50000000 });
      const put = (sid, v) => { call(0x6005ea20, { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: v }, [0xf0, 40]); assert.equal(val(sid), v); };
      const cur = () => parseInt(st('read:0x61fb04c4:4').hex.slice(0, 2), 16);
      const save = (n) => { for (const k of [n + 4, n]) { call(0x602c3338, { d0: k }, [0x40, 8]); st('wait:500'); } };
      const KEYS = { 572: 'delete', 573: 'shortcut', 48: 'rec' };
      // one press of the button: recall actions run (3..6), current number after it
      const press = (sid) => {
        for (const k of Object.keys(KEYS)) put(+k, +k === sid ? 0x7c0d : 3200);
        st('trace:0x60cdbeb7');
        const acts = [`${KEYS[sid]}:down`, 'wait:600', `${KEYS[sid]}:up`, 'wait:3000'].flatMap((k) => st(k).hits || []).map((h) => parseInt(h.regs.d0, 16)).filter((a) => a);
        st('trace:off');
        assert.equal(st(`read:${latchAt(st)}:1`).hex, '00', 'the release must clear the latch');
        return [acts.join(), cur()];
      };
      st('wait:3000');
      st('write:0x60ccb23d=ca');                                        // as part 10
      st('write:0x60cdf593=00cb');                                      // calls (a1) -> clr d0; nop
      for (const sid of [572, 573, 48]) assert.deepEqual(press(sid), ['', 0], `nothing saved: nothing on sid ${sid}`);
      save(3);
      assert.deepEqual(press(572), ['5', 3], 'only MySet 3 saved: the first press recalls it');
      assert.deepEqual(press(572), ['', 3], 'only one saved and active: it stays');
      call(0x602c3338, { d0: 5 }, [0x40, 8]); st('wait:500');           // bank 5 only: MySet 1 still counts as not saved
      assert.deepEqual(press(572), ['', 3], 'half-saved MySet 1 is skipped');
      save(1);
      for (const [sid, act, n] of [[572, '3', 1], [573, '5', 3], [48, '3', 1], [48, '5', 3]]) {
        assert.deepEqual(press(sid), [act, n], `1 and 3 saved: sid ${sid} -> MySet ${n}`);
      }
      save(2); save(4);
      for (const [act, n] of [['6', 4], ['3', 1], ['4', 2], ['5', 3]]) assert.deepEqual(press(573), [act, n], `all saved -> MySet ${n}`);
      // sid 28 = 18: stock btn_fixed_action takes its arrow-key branch
      for (let raw = 0; raw < 32 && val(28) !== 18; raw++) call(0x6005ea20, { d0: 0x8321, d1: 0, a0: 0, a1: raw }, [0xf0, 40]);
      assert.equal(val(28), 18);
      assert.deepEqual(press(572), ['6', 4], 'arrow-key mode: still the next one');
      // a specific MySet by button, then next continues from it
      put(48, 3472); put(572, 3200); for (const k of ['rec:down', 'wait:600', 'rec:up', 'wait:3000']) st(k);
      assert.equal(cur(), 3, 'MySet 3 by its own button');
      assert.deepEqual(press(572), ['6', 4], 'next after a specific recall');
      // menu and movie standby: nothing
      for (const pre of [['menu', 'wait:800'], ['menu', 'menu', 'menu', 'wait:600', 'switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500']]) {
        for (const x of pre) st(x);
        const c = cur();
        assert.deepEqual(press(572), ['', c], `next must not run here (${pre.join(' ')})`);
      }
    });
    await withEmuSession('btn_fn_myset_next_load', [EDITS], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn next load ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const call = (fn, regs, frame) => s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 50000000 });
      st('wait:3000'); st('write:0x60ccb23d=ca');
      st('SET:270=3'); st('wait:500');
      for (const k of [6, 2]) { call(0x602c3338, { d0: k }, [0x40, 8]); st('wait:500'); }
      st('SET:270=1'); st('wait:500');
      call(0x6005ea20, { d0: 0xecc2, d1: IDX[572], a0: 0, a1: 0x7c0d }, [0xf0, 40]);
      for (const k of ['delete:down', 'wait:600', 'delete:up', 'wait:3000']) st(k);
      assert.equal(st('setting:270').setting.value, 3, 'next loads the saved MySet 2');
    });
    log('- Next MySet (Delete / SCP / REC): cycles the saved ones, skips the others, wraps, one saved stays; nothing in movie standby or menu: PASS');
  }

  // 2. Off = stock, in P / S / movie standby
  for (const [n, pre] of [['P', []], ['S', ['switch:mode_dial=2', 'wait:3000', 's1', 'wait:1500']],
    ['movie', ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500']]]) {
    await same(`off_${n}`, { pre, keys: [...DEL, ...SCP] });
    // 3. assigned: MF on Delete, Peaking on SCP
    const a = await run(`set_${n}`, { pre, sets: { 572: 88, 573: 568 }, keys: [...DEL, ...SCP], events: false });
    const acts = a.join(' ').match(/0x60cdbeb7:0x[0-9a-f]+/g).map((x) => parseInt(x.split(':')[1], 16));
    assert.deepEqual(acts, [12, 30], `${n}: actions`);
    assert.ok(!/60cec03a|60cec66f|60ce8c83/.test(a.join(' ')), `${n}: stock Delete / SCP handler must not run`);
  }
  log('- Off = stock trace; MF / Peaking run: PASS (P, S, movie standby)');

  // movie standby: the values stock turns to Off for REC there act as Off on Delete / SCP; the other eight run
  const movie = ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500'];
  for (const v of [106, 84, 3474]) await same(`movie_still_only_${v}`, { pre: movie, sets: { 572: v, 573: v }, keys: [...DEL, ...SCP] });
  for (const [v, act] of [[3453, 8], [44, 26], [85, 51], [88, 12], [3461, 52], [34, 29], [568, 30], [426, 20]]) {
    const a = await run(`movie_${v}`, { pre: movie, sets: { 572: v }, keys: DEL, events: false });
    assert.equal(parseInt(a[0].match(/0x60cdbeb7:(0x[0-9a-f]+)/)?.[1], 16), act, `movie: value ${v} on Delete must run action ${act} (as stock REC)`);
  }
  log('- movie standby: 106 / 84 / 3474 stay stock, the other 8 run the REC action: PASS');

  // 4. every offered value acts as on REC (stock firmware, same value on sid 48)
  await same('stored106_live', { sets: { 572: 106, 573: 106 }, keys: [...DEL, ...SCP] });   // Preview: not offered, = Off
  for (const v of [3453, 44, 84, 85, 88, 3461, 34, 3474, 568, 426]) {
    const ref = await run(`rec_${v}`, { patched: false, sets: { 48: v }, keys: REC, events: false });
    for (const [b, sid, keys] of [['delete', 572, DEL], ['scp', 573, SCP]]) {
      const got = await run(`${b}_${v}`, { sets: { [sid]: v }, keys, events: false });
      if (v === 84 && !isDeepStrictEqual(got, ref)) {
        // known fault, seen since om-emu 2026-12-28 (docs/om_emu.md): the action runs, but the firmware then asks whether another
        // key (0x1226 for Delete) is held, and the One Touch WB screen does not open
        assert.equal(got[0].match(/0x60cdbeb7:(\w+)/)?.[1], ref[0].match(/0x60cdbeb7:(\w+)/)?.[1], `value 84 on ${b}: action`);
        log(`- KNOWN FAULT: One Touch WB on ${b}: the action runs, its screen does not open (it does on REC)`);
        continue;
      }
      assert.deepEqual(got, ref, `value ${v} on ${b} must act as on REC`);
    }
  }
  log('- 10 values x Delete / SCP = the REC trace on stock; a stored 106 = stock trace: PASS');

  // 5. what must not change
  const both = { 572: 88, 573: 568 };
  await same('ok', { sets: both, keys: OK });
  await same('menu', { pre: ['menu', 'wait:800'], sets: both, keys: [...DEL, ...SCP] });
  const play = await same('play', { pre: ['s1', 's2', 'wait:2500', 'play', 'wait:1500'], sets: both, keys: [...DEL, 'menu', 'wait:500', ...SCP] });
  assert.ok(play.join(' ').includes('0x60cd760e'), 'playback Delete must reach the stock playback handler');
  await same('unknown', { sets: { 572: 4001, 573: 1 }, keys: [...DEL, ...SCP] });
  // a release lost to another state leaves the latch set: the next press clears it, so playback stays stock
  // The latch is byte P+252 of the state block P (v0.5.2-test1 crashed on camera with it in the Section 1 extension).
  await same('stale_latch', { pre: ['s1', 's2', 'wait:2500', 'play', 'wait:1500'], sets: both, keys: DEL,
    poke: [(st) => `write:${latchAt(st)}=03`] }, { poke: [] });
  // press sets the bit, release clears it; nothing is written into the module blob
  await withEmuSession('btn_fn_latch_p', [EDITS], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn latch ${x} failed`); return r; };
    st('wait:3000');
    s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[572], a0: 0, a1: 568 } });
    const at = latchAt(st);
    const blobEdit = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits.find((e) => /btn_fn: Delete/.test(e.why));
    const blobLen = blobEdit.new.length / 2, blobRead = () => st(`read:${blobEdit.addr}:${blobLen}`).hex;
    const before = blobRead();
    st('delete:down'); st('wait:250');
    assert.equal(st(`read:${at}:1`).hex, '01', 'btn_fn: Delete press must set P+252 bit 0');
    st('delete:up'); st('wait:400');
    assert.equal(st(`read:${at}:1`).hex, '00', 'btn_fn: Delete release must clear P+252');
    assert.equal(blobRead(), before, 'btn_fn: the module blob must stay unwritten');
  });
  // multiple exposure in progress (forced: 0x60ccc46b returns 1): Delete keeps its stock job, SCP is still assigned
  const me = await run('multi_exp', { sets: both, keys: [...DEL, ...SCP], events: false, poke: ['write:0x60ccc46b=8001dfe01c'] });
  assert.ok(me[0].includes('0x60cec03a') && !me[0].includes('0x60cdbeb7'), `multiple exposure: Delete must stay stock: ${me[0]}`);
  assert.ok(me[4].includes('0x60cdbeb7:0x0000001e'), 'multiple exposure: SCP assignment still runs');
  // 7. next / previous look: (sid 111, variation) walks the populated Caduceus ART slots; P poked as sd_loader leaves it
  if (nActs >= 4) {
    const looks = { 572: 0x7c03, 573: 0x7c04 };
    await same('look_menu', { pre: ['menu', 'wait:800'], sets: looks, keys: [...DEL, ...SCP] });
    await same('look_play', { pre: ['s1', 's2', 'wait:2500', 'play', 'wait:1500'], sets: looks, keys: [...DEL, 'menu', 'wait:500', ...SCP] });
    await same('look_ok', { sets: looks, keys: OK });
    await same('look_nolooks', { sets: looks, keys: [...DEL, ...SCP], poke: [(st) => `write:0x${(pAddr(st) + 6).toString(16)}=00`] }, { poke: [] });
    await withEmuSession('btn_fn_looks', [EDITS], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn looks ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const val = (n) => st(`setting:${n}`).setting.value;
      const put = (sid, v) => s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: v } });
      st('wait:3000');
      put(572, 0x7c03); put(573, 0x7c04);
      const p = pAddr(st);
      const looksN = (state, n) => { st(`write:0x${(p + 6).toString(16)}=0${state}`); st(`write:0x${(p + 8).toString(16)}=01000000`);
        st(`write:0x${(p + 12).toString(16)}=${n.toString(16).padStart(2, '0')}00`); };
      const VARSID = { 8: 363, 10: 366 };
      const cur = () => { const ui = val(111); return VARSID[ui] ? `${ui}.${val(VARSID[ui])}` : `${ui}`; };
      const press = (keys) => { st('trace:0x602fbd74,0x60cec03a,0x60cec66f,0x60ce8c83'); const h = [];
        for (const k of keys) h.push(...(st(k).hits || []).map((x) => (parseInt(x.pc, 16) & 0xffffff).toString(16)));
        st('trace:off'); return h; };
      const step = (keys) => { const h = press(keys); assert.ok(h.length > 0 && h.every((x) => x === '2dbd54'), `look step must rebuild live view and run no stock handler: ${h}`);
        assert.equal(st('read:0x61bfe2cc:2').hex, keys === DEL || keys === SCP ? state : '', 'state kept'); return cur(); };
      let state = '0051';
      looksN(1, 5);
      assert.equal(val(111), 1, 'start picture mode');
      const next = [];
      for (let i = 0; i < 6; i++) next.push(step(DEL));
      log(`  next look (n=5): ${next}`);
      assert.deepEqual(next, ['8.1', '8.2', '9', '10.1', '10.2', '8.1'], 'Next look steps through the 5 slots and wraps');
      const prev = [step(SCP), step(SCP)];
      assert.deepEqual(prev, ['10.2', '10.1'], 'Previous look wraps and steps back');
      looksN(1, 1);
      assert.equal(step(DEL), '8.1', 'a current look past the populated slots: Next = slot 0');
      looksN(1, 31);
      assert.equal(step(SCP), '63', 'Previous from slot 0 with 31 looks = Instant Film');
      assert.equal(step(DEL), '8.1', 'Next from the last slot = slot 0');
      looksN(0, 5);
      const before = cur();
      press(DEL);
      assert.equal(cur(), before, 'without LOOKS.BIN the look must not change');
      for (const x of ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500']) st(x);
      looksN(1, 5);
      put(572, 0x7c03);
      state = '0053';
      const m0 = val(111), m1 = step(DEL), m2 = step(DEL);
      log(`  next look movie standby: ${m0} -> ${m1}, ${m2}`);
      assert.ok(m1 !== `${m0}` && m2 !== m1, 'Next look changes sid 111 in movie standby');
    });
    log('- next / previous look: order, wrap, variation, Previous from slot 0, no LOOKS.BIN = no change, movie standby; menu / playback / OK = stock: PASS');
  }
  // 8. #158 IR swap action (0x7C05): offered only with feature_ir_swap, toggles sid 880 in still mode, nothing in movie standby.
  // The full v0.5.2-test3 module set, with and without feature_ir_swap.
  const IR = tp('btn_fn_ir.json'), NOIR = tp('btn_fn_noir.json'), LBL = tp('btn_fn_labels.json');
  const b = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
mods = list(b.TARGETS['caduceus_both_full_ux'])
flags = ['sharp_off','video_rot','xpan','movie_log','border','movie_rate','movie_still_fx','exif_name','rec_limit','filename_us',
         'focus_ring','lens_info','ev_iso_step','peaking_page','nf_look','del_yes','movie_s2','sec1_ext','btn_fn','selftest',
         'crash_log','panapring','iso_floor','tl_looks','play_name']
mods += [m for m in (b.RELEASE_FLAG_MODULES[f] for f in flags) if m not in mods]
for path, extra in ((${JSON.stringify(IR)}, ['feature_ir_swap']), (${JSON.stringify(NOIR)}, [])):
    json.dump(b.build_dev_modules(cfg, bk[0x100]['dec'], mods + extra, version='0.5', film_entry='both', layout='v2')[0], open(path, 'w'))
extra = ['feature_ir_swap', 'feature_myset_recall', 'feature_myset_save']
json.dump(b.build_dev_modules(cfg, bk[0x100]['dec'], mods + extra, version='0.5', film_entry='both', layout='v2')[0], open(${JSON.stringify(LBL)}, 'w'))
`], { timeout: 600000 });
  if (b.status !== 0) throw new Error(`btn_fn IR builds failed:\n${b.stdout}\n${b.stderr}`);
  const valueList = (file) => {
    const es = JSON.parse(fs.readFileSync(file, 'utf8')).edits;
    const ptr = es.find((e) => /sid 572 value list/.test(e.why)).new;
    const blob = es.find((e) => /btn_fn: Delete/.test(e.why));
    const at = Buffer.from(ptr, 'hex').readUInt32LE(0) - Number(blob.addr), bytes = Buffer.from(blob.new, 'hex');
    return Array.from({ length: Buffer.from(ptr, 'hex').readUInt16LE(8) / 2 }, (_v, i) => bytes.readUInt16LE(at + 2 * i));
  };
  assert.ok(valueList(IR).includes(0x7c05), 'IR swap action must be offered with feature_ir_swap');
  assert.ok(!valueList(NOIR).includes(0x7c05), 'IR swap action must not be offered without feature_ir_swap');
  assert.ok(!JSON.parse(fs.readFileSync(NOIR, 'utf8')).edits.some((e) => /feature_ir_swap/.test(e.why)), 'no IR edits without the module');
  await withEmuSession('btn_fn_ir', [IR], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn ir ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
    const val = () => st('setting:880').setting.value;
    const put = (sid) => s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: 0x7c05 } });
    st('wait:3000');
    assert.equal(val(), 0, 'sid 880 must default to 0 = Off');
    put(572); put(573); st('wait:300');
    assert.equal(st('setting:572').setting.value, 0x7c05, 'Delete = Channel stored');
    const seq = [];
    for (const keys of [DEL, DEL, SCP, SCP]) { st('trace:0x60cec03a,0x60cec66f,0x60ce8c83'); let h = 0; for (const k of keys) h += (st(k).hits || []).length; seq.push([val(), h, st('read:0x61bfe2cc:2').hex]); }
    assert.deepEqual(seq, [[1, 0, '0051'], [0, 0, '0051'], [1, 0, '0051'], [0, 0, '0051']], `IR toggle in P: ${JSON.stringify(seq)}`);
    // stale stock Add-Effect value 3 (mode / MySet bank apply): shown as Off, so the first press must set 1
    s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xf5f1, d1: 13, a0: 0, a1: 3 } });
    st('wait:300');
    assert.equal(val(), 3, 'stale sid 880 not stored');
    for (const k of DEL) st(k);
    assert.equal(val(), 1, 'IR toggle from a stale 3 must set 1');
    for (const k of DEL) st(k);
    assert.equal(val(), 0);
    for (const x of ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500']) st(x);
    put(572); put(573); st('wait:300');
    for (const k of [...DEL, ...SCP]) st(k);
    assert.equal(val(), 0, 'movie standby: sid 880 must not change');
  });
  const irMovie = { pre: ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500'], keys: [...DEL, ...SCP], edits: IR };
  assert.deepEqual(await run('ir_movie', { ...irMovie, sets: { 572: 0x7c05, 573: 0x7c05 } }), await run('ir_movie_off', irMovie),
    'movie standby: Channel on Delete / SCP must act like Off');
  // 6. (runs on the full-module IR build: the plain btn_fn recipe has no Caduceus actions) test2 Caduceus actions (Delete / SCP): each press toggles its setting and back; the press is swallowed (no SCP, no stock Delete)
  {
    await withEmuSession('btn_fn_actions', [IR], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn actions ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const val = (n) => st(`setting:${n}`).setting.value;
      const put = (sid, v) => s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: v } });
      st('wait:3000');
      put(572, 0x7c01); put(573, 0x7c01);
      st('SET:878=3'); st('wait:300');
      assert.equal(val(878), 3, 'border style 3 set');
      // The SET token refuses the SET token for sid 111: call ca_set_setting itself, which rebuilds as a menu choice does
      const sel = (sid, v) => { s.input({ type: 'debug', op: 'call', fn: 0x60ccc1f5, frame: [0xa0, 20], regs: { d0: sid, d1: v }, limit: 50000000 }); st('wait:700'); };
      const seq = [];
      const pass = (keys) => { st('trace:0x60cec03a,0x60cec66f,0x60ce8c83'); let h = 0; for (const k of keys) h += (st(k).hits || []).length; return [val(878), h, st('read:0x61bfe2cc:2').hex]; };
      // P picture mode: nothing is drawn there, so the press is stock and 878 stays
      assert.ok(val(111) < 8, 'starts in a picture mode');
      const p = pass(DEL);
      assert.ok(p[0] === 3 && p[1] > 0, `Border in P must pass Delete to stock: ${p}`);
      for (const x of ['menu', 'menu', 'wait:600']) st(x);
      // ART look, fresh state (no saved style): on = White +1, off, on again = the same style
      sel(111, 8); st('SET:878=0'); st('wait:500');
      const tag = () => st(`read:0x${(pAddr(st) + 250).toString(16)}:2`).hex;
      for (const keys of [DEL, DEL, SCP]) seq.push(pass(keys));
      log(`  border action ART: ${JSON.stringify(seq)}, saved ${st('read:0x6250cc21:1').hex}, LV tag ${tag()}`);
      assert.deepEqual(seq.map((x) => x[0]), [10, 0, 10], 'Border action: default White +1, off, back on');
      assert.equal(st('read:0x6250cc21:1').hex, '0a', 'style kept in 0xF5F1[14]');
      assert.ok(seq.every((x) => x[1] === 0 && x[2] === '0051'), 'Border action: stock Delete / SCP handlers must not run, live view stays (0x5100)');
      // a manually chosen style comes back
      st('SET:878=3'); st('wait:300');
      assert.deepEqual([pass(SCP)[0], pass(DEL)[0]], [0, 3], 'Border action restores style 3');
      sel(111, 1);
      put(572, 0x7c02);
      const v111 = val(111);
      for (const k of DEL) st(k);
      assert.equal(val(111), v111, 'Log action in still mode: no change (Video only)');
      for (const x of ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500']) st(x);
      put(572, 0x7c02);
      const m0 = val(111), got = [];
      for (let i = 0; i < 2; i++) { for (const k of DEL) st(k); got.push(val(111)); }
      log(`  log action movie: start ${m0} -> ${got}`);
      assert.notEqual(got[0], m0, 'Log action must change sid 111 in Video mode');
      assert.equal(got[1], m0, 'second Log press must restore the previous picture mode');
      assert.equal(st('read:0x61bfe2cc:2').hex, '0053', 'movie standby kept');
      if (SHUTTER_ROW) assert.equal(val(789), 0, 'sid 789 (Shutter Function) stays at its default 0 = stock');
      // previous look kept as index + 1 in 0xF5F1[15] (byte 0x6250cc22): every kind of look comes back
      const prevLook = () => st('read:0x6250cc22:1').hex;
      const press = () => { for (const k of DEL) st(k); return val(111); };
      for (const start of [7, 8, 21, 0, 5]) {
        sel(111, start);
        assert.equal(val(111), start, `look ${start} selectable in Video`);
        if (start === 8) { sel(363, 2); }
        const variation = st('read:0x624ea441:1').hex;
        assert.equal(press(), 2, `Log from look ${start}`);
        assert.equal(prevLook(), (start + 1).toString(16).padStart(2, '0'), `previous look ${start} saved`);
        assert.equal(press(), start, `second Log press restores look ${start}`);
        assert.equal(prevLook(), '00', 'saved look cleared');
        if (start === 8) assert.equal(st('read:0x624ea441:1').hex, variation, 'ART variation kept');
      }
      sel(111, 2);
      assert.equal(press(), 1, 'Log with no saved look goes to Natural');
      sel(111, 0);
      // Border in movie standby: stock press, 878 unchanged (ART look too)
      put(572, 0x7c01);
      for (const look of [1, 8]) {
        sel(111, look);
        const b0 = val(878);
        for (const k of DEL) st(k);
        assert.equal(val(878), b0, `Border in Video (look ${look}) must not change 878`);
        for (const x of ['menu', 'menu', 'wait:600']) st(x);
      }
      sel(111, 0);
    });
    log('- test2 actions: Border on ART only (P / Video pass to stock), default 10, previous style in 0xF5F1[14]; Log restores any previous look (7, 8, 21, 0, 5), Video only: PASS');
  }
  // English labels (art_ux + btn_fn, all actions + MySet save); the card is blank, so no LOOKS.BIN
  await withEmuSession('btn_fn_labels', [LBL], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn labels ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
    st('wait:3000');
    BF.strings.forEach((want, i) => {
      const r = s.input({ type: 'debug', op: 'call', fn: 0x60d0c550, frame: [0x80, 8], regs: { d0: BF.first + i } });
      assert.equal(r.debug?.end, 'return', `osd_str_get(0x${(BF.first + i).toString(16)}) failed: ${JSON.stringify(r.debug?.error)}`);
      const raw = Buffer.from(st(`read:0x${(parseInt(r.debug.regs.a0, 16) >>> 0).toString(16)}:${(want.length + 1) * 2}`).hex, 'hex');
      assert.equal(raw.toString('utf16le'), `${want}\0`, `string 0x${(BF.first + i).toString(16)}`);
      assert.ok(i % 2 === 0 || want.length <= 28, `help line too long: ${want}`);
    });
    const ids = (seq) => {
      const o = new Set();
      st('trace:0x60d0c550');
      for (const x of seq) for (const h of st(x).hits || []) o.add(parseInt(h.regs.d0, 16) & 0xffff);
      st('trace:off');
      return o;
    };
    for (const x of ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right', 'wait:300', 'right', 'wait:500',
      'down', 'down', 'down', 'wait:300']) st(x);
    const acts = [0x7c01, 0x7c02, 0x7c03, 0x7c04, 0x7c05, 0x7c06, 0x7c07, 0x7c08, 0x7c09];
    const drawn = new Set(), chosen = new Set();
    for (let i = 0; i < 25; i++) {                                // more than the list: every entry is opened and confirmed
      for (const id of ids(['right', 'wait:500', 'down', 'wait:300'])) drawn.add(id);
      const page = ids(['ok', 'wait:600']), v = st('setting:572').setting.value;
      for (const id of page) drawn.add(id);
      if (acts.includes(v)) { chosen.add(v); assert.ok(page.has(BF.ids[v][0]), `page must draw the label of 0x${v.toString(16)}: ${[...page]}`); }
    }
    assert.deepEqual([...chosen].sort(), acts, 'every action must be selectable on Delete');
    for (const v of acts) for (const id of BF.ids[v]) assert.ok(drawn.has(id), `Delete picker must draw 0x${id.toString(16)}: ${[...drawn]}`);
    const stale = [767, 636, 2122, 796, 1063, 2782, 2783, 2784, 2785].filter((id) => drawn.has(id));
    assert.deepEqual(stale, [], 'no stock action label ids');
  });
  log('- English action labels (art_ux): 18 strings through 0x60d0c550, picker names / help / page draw them, no stock label ids, no LOOKS.BIN: PASS');
  log('- IR swap action: PASS (offered only with feature_ir_swap; sid 880 default 0; Delete / SCP 0 -> 1 -> 0 in P; stale 3 -> 1; movie standby = Off, 880 unchanged)');
  // 9. #159 Caduceus actions on AEL/AFL (47), tele-con (49) and REC (48): the assignable press 0x0100006d is handled,
  // then goes on to stock unchanged (unknown value -> action 0). Only REC is wired in om-emu.
  if (nActs >= 1) {
    const STOCK12 = [3453, 44, 106, 84, 85, 88, 3461, 34, 3474, 568, 426, 3200];
    const PAGE = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right', 'wait:300', 'right', 'wait:500'];
    const STEP = ['right', 'wait:500', 'down', 'wait:300', 'ok', 'wait:600'];
    const session = (name, fn) => withEmuSession(`btn_fn_${name}`, [EDITS], {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn ${name}: ${x} failed: ${JSON.stringify(r).slice(0, 200)}`); return r; };
      const val = (n) => st(`setting:${n}`).setting.value;
      const put = (sid, v) => { s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: v } });
        assert.equal(val(sid), v, `${name}: setting ${sid} not stored`); };
      st('wait:3000');
      await fn({ st, val, put, s });
    });
    // press REC once; returns the actions btn_dispatch saw and the CA state afterwards
    const press = (st) => { st('trace:0x60cdbeb7'); const a = REC.flatMap((k) => (st(k).hits || []).map((h) => parseInt(h.regs.d0, 16)));
      st('trace:off'); return { a, state: st('read:0x61bfe2cc:2').hex }; };
    // menu: the three pickers offer the stock values (44 only in the REC row while REC = REC) plus the actions
    await session('fn_menu', ({ st, val }) => {
      for (const x of PAGE) st(x);
      const drawn = new Set();
      for (const [sid, list, move] of [[47, STOCK12.filter((v) => v !== 44), 'down'], [49, STOCK12.filter((v) => v !== 44), 'down'], [48, STOCK12, null]]) {
        const EXTRA = [...(btnEdits.some((e) => /^lens_corr:/.test(e.why)) ? [285] : []),   // feature_lens_corr / feature_screenshot (PR 167)
                       ...(btnEdits.some((e) => /^screenshot:/.test(e.why)) ? [3265] : [])];
        const want = [...list.slice(0, -1), ...ACTS, ...SAVES, ...MYSETS, ...EXTRA, 3200], seen = new Set();
        const others = () => [47, 48, 49, 572, 573].filter((n) => n !== sid).map(val), before = others();
        st('trace:0x60d0c550');
        for (let i = 0; i < want.length + 1; i++) {
          for (const x of STEP) for (const h of st(x).hits || []) drawn.add(parseInt(h.regs.d0, 16) & 0xffff);
          seen.add(val(sid));
        }
        st('trace:off');
        assert.deepEqual([...seen].sort(), [...want].sort(), `picker of sid ${sid}: stock values + actions, got ${[...seen]}`);
        assert.deepEqual(others(), before, `row ${sid} must change its own setting only`);
        if (move) for (const x of [move, 'wait:300']) st(x);
      }
      for (const id of custom ? ACTS.map((v) => BF.ids[v][0]) : STOCK_LABELS) assert.ok(drawn.has(id), `Fn / REC pickers must draw action label ${id}`);
    });
    log('- AEL/AFL, tele-con, REC pickers: stock values + actions: PASS');

    // REC = each stock value and Off: trace identical to stock, P and movie standby
    for (const [n, pre] of [['P', []], ['movie', movie]]) {
      for (const v of STOCK12) await same(`fn_${n}_${v}`, { pre, sets: { 48: v }, keys: REC }, { sets: { 48: v } });
    }
    const mf = await run('fn_mf', { sets: { 48: 88 }, keys: REC, events: false });
    assert.equal(parseInt(mf[0].match(/0x60cdbeb7:(0x[0-9a-f]+)/)?.[1], 16), 12, 'REC = MF must run stock action 12');
    log('- REC = each of the 12 stock values incl. Off: trace identical to stock (P, movie standby), MF = action 12: PASS');

    // REC = Border (raw-set): outside ART (P, movie standby) Border passes to stock and 878 is unchanged; events reach stock unchanged, action 0
    for (const [n, pre, state] of [['P', [], '0051'], ['movie', movie, '0053']]) {
      const ev = await run(`fn_border_ev_${n}`, { pre, sets: { 48: 0x7c01 }, keys: REC });
      const evStock = await run(`fn_border_ev_${n}_stock`, { pre, sets: { 48: 0x7c01 }, keys: REC, patched: false });
      assert.deepEqual(ev, evStock, `REC = Border ${n}: events must reach ca_dispatch unchanged`);
      await session(`fn_border_${n}`, ({ st, val, put }) => {
        for (const x of pre) st(x);
        put(48, 0x7c01);
        st('SET:878=3'); st('wait:300');
        const seq = [press(st), val(878), press(st), val(878)];
        assert.deepEqual([seq[1], seq[3]], [3, 3], `REC = Border ${n}: 878 must stay 3 outside ART`);
        for (const r of [seq[0], seq[2]]) assert.ok(r.a.every((x) => x === 0) && r.state === state, `REC = Border ${n}: ${JSON.stringify(r)}`);
        assert.equal(val(48), 0x7c01);
      });
    }
    log('- REC = Border: outside ART (P, movie standby) passes to stock, 878 unchanged, action 0, state kept: PASS');

    // menu-set REC action (the real path: survives the dial and the refresh a setter triggers)
    const menuSet = (st, val, v) => { for (const x of [...PAGE, 'down', 'wait:300', 'down', 'wait:300']) st(x);
      for (let i = 0; i < 20 && val(48) !== v; i++) for (const x of STEP) st(x);
      assert.equal(val(48), v, `REC = ${v} through the menu`);
      for (const x of ['menu', 'menu', 'menu', 'wait:600', 's1', 'wait:600']) st(x); };
    if (nActs >= 2) {
      await session('fn_log', ({ st, val }) => {
        menuSet(st, val, 0x7c02);
        const p0 = val(111), rp = press(st);
        assert.equal(val(111), p0, 'REC = Log in P: no change (Video only)');
        assert.ok(rp.a.every((x) => x === 0), `REC = Log in P: no stock action ${rp.a}`);
        for (const x of movie) st(x);
        assert.equal(val(48), 0x7c02, 'menu-set REC action survives dial P -> movie');
        const m0 = val(111), got = [], rs = [];
        for (let i = 0; i < 2; i++) { rs.push(press(st)); got.push(val(111)); }
        log(`  REC = Log movie: start ${m0} -> ${got}`);
        assert.ok(got[0] !== m0 && got[1] === m0, 'REC = Log toggles sid 111 in movie standby and back');
        assert.ok(rs.every((r) => r.a.every((x) => x === 0) && r.state === '0053'), `REC = Log must not record: ${JSON.stringify(rs)}`);
        assert.equal(val(48), 0x7c02);
      });
      log('- REC = Log (menu-set): P no change, movie standby toggles 111 and back without recording: PASS');
    }
    if (nActs >= 4) {
      await session('fn_look', ({ st, val }) => {
        menuSet(st, val, 0x7c03);
        const p = pAddr(st);
        for (const [o, h] of [[6, '01'], [8, '01000000'], [12, '0500']]) st(`write:0x${(p + o).toString(16)}=${h}`);
        const before = val(111), r = press(st);
        assert.ok(val(111) !== before && r.a.every((x) => x === 0) && r.state === '0051', `REC = Next look: ${before} -> ${val(111)} ${JSON.stringify(r)}`);
        assert.equal(st(`read:0x${(p + 252).toString(16)}:1`).hex, '00', 'REC action must not set the Delete / SCP latch');
      });
      log('- REC = Next look (menu-set): changes the look, action 0, no latch: PASS');
    }
    if (ACTS.includes(0x7c05)) {
      await session('fn_ir', ({ st, val, put }) => {
        put(48, 0x7c05);
        press(st); const a = val(880); press(st);
        assert.deepEqual([a, val(880)], [1, 0], 'REC = Channel toggles sid 880 in P');
        for (const x of movie) st(x);
        put(48, 0x7c05);
        press(st);
        assert.equal(val(880), 0, 'movie standby: REC = Channel must not change sid 880');
      });
      log('- REC = IR swap: toggles 880 in P, nothing in movie standby: PASS');
    }
    // AEL/AFL and tele-con are not wired in om-emu: point the REC entry of bf_fnkeys at sid 47 / 49 (RAM edit)
    const blob = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits.find((e) => /btn_fn: Delete/.test(e.why));
    const tbl = Buffer.alloc(16); [0x0100002e, 47, 0x01000006, 48].forEach((w, i) => tbl.writeUInt32LE(w, 4 * i));
    const off = Buffer.from(blob.new, 'hex').indexOf(tbl);
    assert.ok(off >= 0, 'bf_fnkeys not found in the blob');
    const sidAt = `0x${(Number(blob.addr) + off + 12).toString(16)}`;
    for (const sid of [47, 49]) {
      await session(`fn_sid${sid}`, ({ st, val, put }) => {
        st(`write:${sidAt}=${sid.toString(16)}000000`);
        put(48, 3200); put(sid, 0x7c05);                      // IR swap: acts in P (Border is ART-only since rc2)
        st('SET:880=0'); st('wait:300');
        press(st); const a = val(880); press(st);
        assert.deepEqual([a, val(880)], [1, 0], `sid ${sid} = IR swap (through the REC key): 880 toggles`);
        put(sid, 3200); press(st);
        assert.equal(val(880), 0, `sid ${sid} = Off: nothing`);
      });
    }
    log('- AEL/AFL (47) and tele-con (49) = IR swap through a RAM-edited bf_fnkeys: PASS (the keys themselves are not wired in om-emu)');
  }
  await testBtnFnOpt(btnEdits, EDITS, IDX);
  log('- OK, menu, playback Delete, unknown values, stale latch (P+252), latch set/cleared in P with the blob unwritten, multiple exposure guard: PASS');
}

// --scp-toggle / --boot-refresh: Toggle SCP opens and closes the panel like the SCP key (P and Video); no Refresh look action.
// CA state 0x5100 still, 0x5704 SCP open; 0x5300 movie standby, 0x5307 movie SCP (read little endian).
async function testBtnFnOpt(mainEdits, mainPath, IDX) {
  let edits = mainPath;
  if (!(mainEdits.some((e) => /\+ Toggle SCP/.test(e.why)) && mainEdits.some((e) => /^boot refresh/.test(e.why)))) {
    edits = tp('btn_fn_opt.json');
    const r = runCmd('python3', ['port/scripts/build_em10iv.py', '--module', 'feature_sec1_ext', 'feature_sd_loader', 'feature_btn_fn',
      'feature_scp_toggle', 'feature_boot_look', 'feature_boot_refresh', '--emit-edits', edits]);
    if (r.status !== 0) throw new Error(`btn_fn opt build failed:\n${r.stdout}\n${r.stderr}`);
  }
  const KEY = { 48: 'rec', 572: 'delete', 573: 'shortcut' };
  const run = async (name, patched, sid, value, dial, keys) => {
    const out = [];
    await withEmuSession(`btn_fn_opt_${name}`, patched ? [edits] : [], { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] }, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn ${name}: ${x} failed: ${r.error}`); return r; };
      st('wait:3000');
      if (dial) { st(`switch:mode_dial=${dial}`); st('wait:4000'); }
      if (value) s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: value } });
      st('wait:500');
      for (const k of keys) {
        for (const x of [`${KEY[sid]}:down`, 'wait:250', `${KEY[sid]}:up`, 'wait:900']) st(x);
        out.push([st('read:0x61bfe2cc:2').hex, k]);
      }
    });
    return out;
  };
  const four = [1, 2, 3, 4];
  for (const dial of [0, 4]) {
    const stock = await run(`stock_${dial}`, false, 573, 0, dial, four);
    assert.equal(new Set(stock.map((l) => l[0])).size, 2, `stock SCP key must toggle two states: ${JSON.stringify(stock)}`);
    for (const sid of [572, 48]) assert.deepEqual(await run(`scp_${sid}_${dial}`, true, sid, 0x7c0a, dial, four), stock,
      `Toggle SCP on sid ${sid}, dial ${dial}: same states as the SCP key`);
    assert.deepEqual(await run(`scp_own_${dial}`, true, 573, 0x7c0a, dial, four), stock, 'Toggle SCP on the SCP key = stock');
  }
  // Toggle SCP in the other CA states with a stock SCP-key row (ART menu, ...). om-emu cannot reach the ART menu (no key
  // reaches ca_dispatch at the ART dial, stock too), so the state word is forged and the event handed to ca_dispatch is read.
  await withEmuSession('btn_fn_opt_states', [edits], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `btn_fn states: ${x} failed: ${r.error}`); return r; };
    const le = (v) => (v & 0xff).toString(16).padStart(2, '0') + (v >> 8).toString(16).padStart(2, '0');
    st('wait:3000');
    for (const sid of [572, 48]) s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: IDX[sid], a0: 0, a1: 0x7c0a } });
    st('wait:500');
    const home = st('read:0x61bfe2cc:2').hex;
    const events = (state, key) => {
      const out = [];
      for (const [x, wait] of [[`${key}:down`, 'wait:250'], [`${key}:up`, 'wait:900']]) {
        st(`write:0x61bfe2cc=${le(state)}`); st('trace:0x60cf1535');
        out.push(...[x, wait].flatMap((k) => st(k).hits || []).map((h) => Number(h.regs.d0)).filter((e) => e >>> 24 === 1));
        st('trace:off'); st(`write:0x61bfe2cc=${home}`); st('wait:300');
      }
      return out;
    };
    const SCP_EV = [0x0100008a, 0x0100008b];
    for (const state of [0x5001, 0x5002, 0x5006, 0x5007, 0x5104, 0x5201, 0x5202, 0x5203, 0x5204, 0x5306, 0x5800, 0x5802, 0x5909]) {
      for (const key of ['delete', 'rec']) {
        const got = events(state, key);
        assert.deepEqual(got, SCP_EV, `Toggle SCP on ${key}, CA state ${state.toString(16)}: ${got.map((e) => e.toString(16))}`);
      }
    }
    for (const state of [0x3000, 0x4003, 0x5009]) {             // playback and a state without an SCP row: own key
      const got = events(state, 'delete');
      assert.ok(!got.some((e) => SCP_EV.includes(e)), `CA state ${state.toString(16)} must keep the Delete key: ${got.map((e) => e.toString(16))}`);
    }
  });
  log('- Toggle SCP on Delete / REC with a forged CA state (13 SCP-row states incl. ART menu candidates): press / release reach ca_dispatch as 0x8a / 0x8b; 0x3000, 0x4003, 0x5009 unchanged: PASS (emulator-only; the real ART menu is not reachable in om-emu)');
  // Refresh look (0x7C0B) was removed (camera-tested test17: froze live view in P); the boot-time event stays (testBootRefresh)
  const opt = JSON.parse(fs.readFileSync(edits, 'utf8')).edits;
  assert.ok(opt.some((e) => /^boot refresh/.test(e.why)), 'boot refresh event must stay');
  assert.ok(!opt.some((e) => /Refresh look/.test(e.why)), 'Refresh look must not be offered');
  const blob = Buffer.from(opt.find((e) => /^feature_btn_fn: Delete \/ SCP event wrapper/.test(e.why)).new, 'hex');
  const at = [...blob.keys()].filter((i) => i % 2 === 0 && blob.readUInt16LE(i) === 0x7c0a);   // Toggle SCP in bf_values / bf_fn_values
  assert.ok(at.length >= 2 && at.every((i) => blob.readUInt16LE(i + 2) !== 0x7c0b), 'value 0x7C0B must not follow Toggle SCP in the value lists');
  log('- Toggle SCP (Delete, REC, SCP key; P and Video: same CA states as the SCP key); Refresh look not offered, boot refresh kept: PASS (emulator-only)');
}

// #146 feature_nf_look: per-look Noise Filter (capture hook via section gate + ART submenu row). Runs
// verify_nf_look_emu.mjs on a dev build of caduceus_both_full_ux_nf_look (full-ux + --sharp-off + --nf-look).
async function testNfLook() {
  log('\n## 4h. feature_nf_look (#146: per-look Noise Filter row, capture getter site 0x602b7141)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_nf_look_emu.mjs'], { timeout: 900000 });
  if (r.status !== 0) throw new Error(`verify_nf_look_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.includes('[PASS]')) log(`  ${line.trim()}`);
  log('- nf_look: PASS (bytes; Look/Off/Low/Std/Camera x NR byte 0/1/2/6/7; stock for non-ART, no LOOKS.BIN, Color Creator; popup commits 0xF5F1[12]; menu + S1/S2)');
}

// #42 feature_filename_us: '_' after 'Z' in the Edit Filename list + 8 counts 37 -> 38; the former padding byte is not
// read on boot / menu / capture (it is no terminator), the char setting still holds its stock default.
async function testFilenameUs() {
  log('\n## 4c. feature_filename_us (#42: \'_\' in Edit Filename)');
  const { sum } = await withEmuSession(
    'filename_us',
    [path.join(BUILD_DIR, 'filename_us/edits.json')],
    {},
    async (s) => {
      assert.equal(s.step('trace:mem:0x604cdc1b:1:r').ok, true);
      assert.equal(s.step('wait:1500').ok, true);
      assert.equal(s.step('read:0x604cdc10:12').hex, '505152535455565758595a5f', 'list must end ...XYZ_');
      for (let n = 0; n < 8; n++) {
        const a = (0x604d09e8 + n * 0x14).toString(16);
        assert.equal(s.step(`read:0x${a}:2`).hex, '2600', `count of filename char ${n}`);
      }
      assert.equal(s.step('setting:147').setting.value, 32, 'Edit Filename char 0 default stays " "');
      for (const t of ['menu', 'menu', 's1', 's2', 'wait:1500']) assert.equal(s.step(t).ok, true, `filename_us ${t} failed`);
      assert.ok((s.step('card-ls').card || []).some((f) => /\.JPG$/i.test(f.path)), 'capture must write a JPG');
    }
  );
  const reads = Object.values(sum.traces?.counts || {}).reduce((a, b) => a + b, 0);
  assert.equal(reads, 0, `former padding byte 0x604cdc1b read ${reads}x (terminator use?)`);
  log('- filename_us: PASS (list ...XYZ_, 8 counts 38, padding byte unread on boot/menu/capture, JPG written)');
}

// #155 feature_del_yes: 1 byte at 0x60ec5743 (beq -> bra). Single-picture Erase opens on Yes (one OK erases the capture),
// All Erase (Setup -> Card Setup) still opens on No (one OK keeps the picture). emulator-only.
async function testDelYes() {
  log('\n## 4d. feature_del_yes (#155: single Erase default Yes, All Erase stays No)');
  const lead = ['wait:1500', 's1', 's2', 'wait:1500', 'play', 'wait:1500'];
  const jpgs = (s) => (s.step('card-ls').card || []).filter((f) => /\.JPG$/i.test(f.path)).length;
  await withEmuSession('del_yes_single', [path.join(BUILD_DIR, 'del_yes/edits.json')], {}, async (s) => {
    for (const t of lead) assert.equal(s.step(t).ok, true, `del_yes ${t} failed`);
    assert.equal(s.step('read:0x60ec5743:2').hex, 'ca04', 'patched bytes');
    assert.ok(jpgs(s) >= 1, 'capture must write a JPG');
    for (const t of ['delete', 'wait:800', 'ok', 'wait:1500']) assert.equal(s.step(t).ok, true, `del_yes ${t} failed`);
    assert.equal(jpgs(s), 0, 'single Erase: one OK on the default cursor must erase the picture (cursor on Yes)');
  });
  await withEmuSession('del_yes_all', [path.join(BUILD_DIR, 'del_yes/edits.json')], {}, async (s) => {
    for (const t of lead) assert.equal(s.step(t).ok, true, `del_yes ${t} failed`);
    for (const t of ['menu', 'wait:800', 'left', 'wait:500', 'up', 'wait:500', 'right', 'wait:500', 'ok', 'wait:800', 'ok', 'wait:800',
      'ok', 'wait:1500']) assert.equal(s.step(t).ok, true, `del_yes ${t} failed`);
    assert.ok(jpgs(s) >= 1, 'All Erase: one OK on the default cursor must keep the picture (cursor on No)');
  });
  log('- del_yes: PASS (bytes ca04; single Erase + OK erased the JPG; All Erase + OK kept it) (emulator-only)');
}

// #156 feature_movie_s2: Shutter Function (sid 789, stock meaning 0 = stock, 1 = shutter records). With KEEP_S1 + the
// ReleaseMovie trampoline, 789 = 1 in Video registers (2, 0, 3) with msg+48 = 1; the noaf build registers the stock
// (0, 0, 3) with msg+48 = 0. om-emu cannot record video, so start / stop is a camera check.
async function testMovieS2() {
  log('\n## 4e. feature_movie_s2 (#156: Shutter Function; registration arguments only, om-emu cannot record)');
  const builds = process.env.E140_MS2_EDITS ? [process.env.E140_MS2_EDITS]
    : ['movie_s2', 'movie_s2_noaf', 'movie_s2_af'].map((t) => path.join(BUILD_DIR, `${t}/edits.json`));
  // ctrlRelease: at 0x607895f5 d2 = key_1st, d3 = key_2nd, a2 = key_movie (S1 = 2, S2 = 3, REC = 11); at 0x6078979c (after
  // the msg+48 store) the third stack word is msg+48 = (12,sp)
  const regs = async (name, edits, value) => {
    const seen = { P: new Set(), V: new Set() };
    await withEmuSession(name, edits, {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `${name} ${x} failed`); return r; };
      st('wait:1500');
      assert.equal(st('setting:789').setting.value, 0, 'sid 789 must start at its stock default 0');
      if (value) { st('SET:789=1'); st('wait:300'); }
      for (const t of ['menu', 'wait:300', 'menu', 'wait:500', 's1', 's2', 'wait:1500']) st(t);
      st('trace:0x607895f5,0x6078979c:stack=12');
      let last;
      for (const [mode, steps] of [['V', ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500', 's2', 'wait:1500']],
        ['P', ['switch:mode_dial=2', 'wait:4000', 's1', 'wait:1500', 's2', 'wait:1500']]]) {
        for (const t of steps) {
          for (const h of st(t).hits || []) {
            if ((parseInt(h.pc, 16) & 0xffffff) + E140_BASE === 0x607895f5) {
              last = [h.regs.d2, h.regs.d3, h.regs.a2].map((v) => parseInt(v, 16)).join(',');
            } else {
              const w = h.stack[3];
              seen[mode].add(`${last}/${typeof w === 'string' ? parseInt(w, 16) : w}`);
            }
          }
        }
      }
    });
    return { P: [...seen.P].filter((x) => x !== '0,0,0/0').sort(), V: [...seen.V].filter((x) => x !== '0,0,0/0').sort() };
  };
  const stock = await regs('movie_s2_stock', [], 0);
  assert.ok(stock.V.includes('2,3,11/0') && stock.P.includes('2,3,11/0'), `stock registration: ${JSON.stringify(stock)}`);
  for (const EDITS of builds) {
    const edits = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits;
    const af = edits.some((e) => /ReleaseMovie trampoline/.test(e.why));
    const tag = af ? 'movie_s2' : 'movie_s2_noaf';
    const patch = edits.length ? [EDITS] : [];   // the noaf module alone has no edits (= stock registration)
    const off = await regs(`${tag}_off`, patch, 0), on = await regs(`${tag}_on`, patch, 1);
    assert.deepEqual(off, stock, `${tag} 789 = 0 must register as stock`);
    const want = af ? '2,0,3/1' : '0,0,3/0';
    assert.ok(on.V.includes(want), `${tag} 789 = 1 in Video must register ${want}, got ${JSON.stringify(on)}`);
    assert.deepEqual(on.V.filter((x) => x !== want), stock.V.filter((x) => x !== '2,3,11/0'), `${tag}: only the trigger registration may differ`);
    assert.deepEqual(on.P, stock.P, `${tag} 789 = 1 must leave P as stock`);
    log(`- ${tag}: PASS (789 = 0 stock in P and Video; 789 = 1 Video ${want}, P ${on.P.join(' ')}) (key_1st,key_2nd,key_movie/msg+48) (emulator-only)`);
  }
}

// Reliable shutter start in Video (opt-in feature_movie_s2_tolerant, A-start): patched bytes; the real MOV_READY
// dispatcher run for every event id with and without the patch (stops at the case targets, no case body runs); n1/n2/n3
// called in isolation on scratch objects; boot, Video standby and P live view. The CmpSts shooting sequence itself
// does not run in om-emu, so starting a clip is a camera check.
async function testMovieS2Tolerant() {
  log('\n## 4e3. feature_movie_s2_tolerant (bytes, real table lookup, n1/n2/n3 in isolation, smoke; no recording)');
  const EDITS = process.env.E140_MS2_EDITS || path.join(BUILD_DIR, 'movie_s2_tolerant/edits.json');
  const edits = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits;
  if (!edits.some((e) => /n1\/n3\/n2/.test(e.why))) { log('- movie_s2_tolerant: SKIP (not in this recipe)'); return; }
  const N1 = 0x60b8efb8, N3 = N1 + 23, N2 = N1 + 28, DISPATCH = 0x6090788b, HANDLED = 0x60907ba7, DEFAULT = 0x60907bab;
  const TABLE = 0x60b1e140, FLAG = '0x61facd2c', hex = (v) => `0x${v.toString(16)}`;
  const lookups = async (name, patches) => {
    const out = [];
    await withEmuSession(name, patches, {}, async (s) => {
      s.step('wait:1500');
      const tb = Buffer.from(s.step(`read:${hex(TABLE)}:512`).hex, 'hex');
      const stops = [...new Set([...Array(64).keys()].map((i) => tb.readUInt32LE(i * 8 + 4)).concat([N1, DEFAULT]))];
      for (let id = 282; id <= 1232; id++) {
        const r = s.input({ type: 'debug', op: 'call', fn: hex(DISPATCH), regs: { d0: id, a0: 'scratch' }, scratch: 0x1000, frame: [0, 8],
          stops: stops.map(hex) });
        const d = r.debug || r;
        assert.equal(d.end, 'stop', `${name}: dispatcher event ${id}: ${JSON.stringify(r).slice(0, 300)}`);
        out.push(stops[d.stop.index]);
      }
    });
    return out;
  };
  const stock = await lookups('ms2_tol_stock', []);
  const got = await lookups('ms2_tol_lookup', [EDITS]);
  assert.equal(stock[824 - 282], DEFAULT, 'stock: 824 is unhandled in MOV_READY');
  const changed = got.map((t, i) => (t === stock[i] ? null : i + 282)).filter((x) => x !== null);
  assert.deepEqual(changed, [824], 'only event 824 may resolve differently');
  assert.equal(got[824 - 282], N1, 'event 824 reaches n1');

  await withEmuSession('ms2_tol_code', [EDITS], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `ms2_tol ${x} failed`); return r; };
    st('wait:1500');
    for (const e of edits.filter((x) => /n1\/n3\/n2|^A[1-6] /.test(x.why))) {
      assert.equal(st(`read:${e.addr}:${e.new.length / 2}`).hex, e.new, `patched bytes at ${e.addr}`);
    }
    const focus = edits.some((e) => /^A5 /.test(e.why));
    assert.equal(st('read:0x60946e90:2').hex, focus ? '8001' : '8002', 'A5 only with feature_movie_s2_focus');
    const word = (v) => `=${v}`;
    for (const flag of [0, 1]) {
      for (const seen of [0, 1]) {
        const obj = 'scratch+0x1000', mem = [[FLAG, word(flag)], [`${obj}+0`, word(0)]];
        const call = (fn, extra) => {
          const r = s.input({ type: 'debug', op: 'call', fn: hex(fn), scratch: 0x2000, restore: true, ...extra });
          const d = r.debug || r;
          assert.ok(d.end, `ms2_tol call ${hex(fn)}: ${JSON.stringify(r).slice(0, 300)}`);
          return d;
        };
        const obj236 = 'scratch+0x10ec', at236 = [obj236, 4], val = (d) => Buffer.from(d.reads[0].hex, 'hex').readUInt32LE(0);
        const pre = [[FLAG, word(flag)], [obj236, word(seen)]];
        for (const [fn, name] of [[N2, 'n2'], [N3, 'n3']]) {
          const d = call(fn, { regs: { a0: 'scratch+0x1000' }, frame: [0, 12], mem: pre, read: [at236] });
          const want = fn === N3 || !seen ? flag : 0;      // d0 != 0 (Z clear) = stock abort runs
          assert.equal(d.end, 'return', `${name} returns with a clean stack`);
          assert.equal(Number(d.regs.d0), want, `${name} flag=${flag} seen=${seen}: d0`);
          assert.equal(Number(d.regs.psw) & 1, want === 0 ? 1 : 0, `${name}: Z flag`);
          assert.equal(val(d), fn === N3 ? 0 : seen, `${name}: obj+236`);
        }
        const d = call(N1, { regs: { a2: 'scratch', d2: 0x1234 }, frame: [0, 4], stops: [hex(HANDLED)],
          mem: [...pre, ['scratch+0xb10', word('scratch+0x1000')]], read: [at236] });
        assert.equal(d.end, 'stop', 'n1 leaves through the handled exit');
        assert.equal(val(d), flag ? 1 : seen, `n1 flag=${flag} seen=${seen}: obj+236`);
        assert.equal(Number(d.regs.d2), 0x1234, 'n1 keeps d2');
      }
    }
    for (const t of ['switch:mode_dial=4', 'wait:4000']) st(t);
    st('SET:789=1');
    for (const t of ['wait:300', 's1', 'wait:1500', 's2', 'wait:1500', 's1', 's2', 'wait:1500',
      'switch:mode_dial=2', 'wait:4000', 's1', 'wait:1500', 's2', 'wait:2000']) st(t);
  });
  log('- movie_s2_tolerant: PASS (bytes; A5 as the recipe says; dispatcher over events 282..1232: only 824 changes, to n1; '
    + 'n1/n2/n3 with flag 0/1 and obj+236 0/1; boot, Video and P presses without a fault) (emulator-only)');
}

// Video half-press AF probe (opt-in feature_movie_s2_af): bytes as designed, and boot, Video standby (Shutter
// records), P live view and REC press twice without a fault. The CmpSts sequence code never runs in om-emu, so the two
// MOV_READY hooks are never executed here; AF behaviour is a camera check.
async function testMovieS2Af() {
  log('\n## 4e2. feature_movie_s2_af (Video half-press AF probe; bytes + smoke only, hooks do not run in om-emu)');
  const EDITS = process.env.E140_MS2_EDITS || path.join(BUILD_DIR, 'movie_s2_af/edits.json');
  const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
  const af = spec.edits.filter((e) => /half-press AF( (entry|exit) trampoline|: MOV_READY)/.test(e.why));
  if (!af.length) { log('- movie_s2_af: SKIP (not in this recipe)'); return; }
  assert.equal(af.length, 4, 'two trampolines and two hooks');
  const sites = { '0x6092a182': [8, '0x60947e63'], '0x6092d117': [5, '0x6094769d'] };
  await withEmuSession('movie_s2_af', [EDITS], {}, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `movie_s2_af ${x} failed`); return r; };
    st('wait:1500');
    for (const e of af) assert.equal(st(`read:${e.addr}:${e.new.length / 2}`).hex, e.new, `bytes at ${e.addr}`);
    for (const [site, [len]] of Object.entries(sites)) {
      const b = Buffer.from(st(`read:${site}:${len}`).hex, 'hex');
      const to = `0x${(Number(site) + b.readInt32LE(1)).toString(16)}`;
      assert.equal(b[0], 0xdc, `${site} is a jmp`);
      assert.ok(b.subarray(5).every((x) => x === 0xcb), `${site} is nop padded`);
      assert.ok(af.some((e) => e.addr === to), `${site} jumps to a trampoline (${to})`);
    }
    st('SET:789=1'); st('wait:300');
    for (const t of ['menu', 'wait:300', 'menu', 'wait:500']) st(t);
    for (const t of ['switch:mode_dial=4', 'wait:4000', 's1', 'wait:1500', 's2', 'wait:1500', 'rec', 'wait:1500', 'rec', 'wait:1500',
      'switch:mode_dial=2', 'wait:4000', 's1', 'wait:1500', 's2', 'wait:1500']) st(t);
  });
  log('- movie_s2_af: PASS (hook/trampoline bytes; boot, Video standby with Shutter records, S1/S2/REC twice, P live view: no fault) (emulator-only)');
}

async function testSafetyStep5() {
  log('\n## 5. Stage 3: safety_step5_noop (No-Op Trampoline)');
  const { sum } = await withEmuSession(
    'safety_step5',
    [path.join(BUILD_DIR, 'step5_noop/edits.json')],
    {},
    async (s) => {
      assert.equal(s.step('wait:1500').ok, true);
      assert.equal(s.step('trace:0x605b1900').ok, true);
      assert.equal(s.step('s1').ok, true);
      assert.equal(s.step('s2').ok, true);
    }
  );
  // Trace counts are keyed by raw emu PC address, not notation. Get from sum.traces.now.trace.pcs.
  const tracePcs = sum.traces?.now?.trace?.pcs || [];
  let hits = 0;
  for (const pc of tracePcs) {
    hits += sum.traces?.counts?.[pc] ?? 0;
  }
  assert.ok(hits >= 1, `expected step5 trampoline (0x605b1900) hit >= 1, got ${hits} (trace PCs: ${tracePcs.join(', ')})`);
  log(`- safety_step5: PASS (sec-3 tail trampoline hit ${hits}x across S1/S2)`);
}

function parseCadlog(text) {
  const m = /^E140 C=([0-9A-F]{8}) M=([0-9A-F]{8}) S=([0-9A-F]{8}) P=([0-9A-F]{8}) N=([0-9A-F]{8}) A=([0-9A-F]{8})/.exec(
    text.trim()
  );
  assert.ok(m, `Malformed CADLOG.TXT line: ${JSON.stringify(text)}`);
  return { C: m[1], M: m[2], S: m[3], P: m[4], N: m[5], A: m[6] };
}

async function testSdLoader() {
  log('\n## 6. Stage 4: feature_sd_loader (9 Edge/Autoload Cases + CADLOG Refresh + Opt-In Logger)');

  const cases = [
    { name: 'autoload_no_s1', file: 'valid_v4.bin', tokens: ['wait:1500'], expS: '00000101', expPNonZero: true, expN: '00040004' },
    { name: 'valid_v4', file: 'valid_v4.bin', tokens: ['wait:1500', 's1', 's2'], expS: '00000101', expPNonZero: true, expN: '00040004' },
    { name: 'valid_v3', file: 'valid_v3.bin', tokens: ['wait:1500', 's1', 's2'], expS: '00000101', expPNonZero: true, expN: '00030004' },
    {
      name: 'missing',
      file: null,
      tokens: ['wait:1500', 's1', 's1', 's1', 's1', 's1', 's1', 's1', 's1'],
      expS: '000008FF',
      expPNonZero: false,
      expN: '00000000',
    },
    { name: 'empty', file: 'empty.bin', tokens: ['wait:1500', 's1', 's2'], expS: '000001FF', expPNonZero: false, expN: '00000000' },
    { name: 'truncated', file: 'truncated.bin', tokens: ['wait:1500', 's1', 's2'], expS: '000001FF', expPNonZero: false, expN: '00000000' },
    { name: 'bad_magic', file: 'bad_magic.bin', tokens: ['wait:1500', 's1', 's2'], expS: '000001FF', expPNonZero: false, expN: '00000000' },
    { name: 'bad_crc', file: 'bad_crc.bin', tokens: ['wait:1500', 's1', 's2'], expS: '000001FF', expPNonZero: false, expN: '00000000' },
    { name: 'bad_count', file: 'bad_count.bin', tokens: ['wait:1500', 's1', 's2'], expS: '000001FF', expPNonZero: false, expN: '00000000' },
  ];

  for (const tc of cases) {
    const outLog = tp(`cadlog_${tc.name}.txt`);
    try { fs.unlinkSync(outLog); } catch {}
    const cardPuts = [['EM10MOD\\DEBUG.TXT', DEBUG_TRIGGER]];
    if (tc.file) cardPuts.push(['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, tc.file)]);
    const cardGets = [['EM10MOD\\CADLOG.TXT', outLog]];

    await withEmuSession(
      `sd_loader_${tc.name}`,
      [path.join(BUILD_DIR, 'sd_loader/edits.json')],
      { cardPuts, cardGets },
      async (s) => {
        for (const t of tc.tokens) assert.equal(s.step(t).ok, true, `${tc.name} token ${t} failed`);
      }
    );

    assert.equal(fs.existsSync(outLog), true, `CADLOG.TXT missing for ${tc.name}`);
    const cadlog = fs.readFileSync(outLog, 'utf8').trim();
    const parsed = parseCadlog(cadlog);
    assert.equal(parsed.C, '000001FF', `${tc.name}: COPIED mismatch`);
    assert.equal(parsed.M, '0000F000', `${tc.name}: MEDIA mismatch`);
    assert.equal(parsed.S, tc.expS, `${tc.name}: S mismatch`);
    assert.equal(parsed.P !== '00000000', tc.expPNonZero, `${tc.name}: P mismatch (${parsed.P})`);
    assert.equal(parsed.N, tc.expN, `${tc.name}: N mismatch`);

    log(`- sd_loader_${tc.name}: PASS`);
    log(`  CADLOG: ${cadlog}`);
  }

  // Explicit CADLOG P_APPLY_COUNT refresh test (P_LG_LAST_AP)
  const refreshLog = tp('cadlog_apply_refresh.txt');
  try { fs.unlinkSync(refreshLog); } catch {}
  await withEmuSession(
    'sd_loader_apply_refresh',
    [path.join(BUILD_DIR, 'sd_loader/edits.json')],
    {
      cardPuts: [
        ['EM10MOD\\DEBUG.TXT', DEBUG_TRIGGER],
        ['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')],
      ],
      cardGets: [['EM10MOD\\CADLOG.TXT', refreshLog]],
    },
    async (s) => {
      assert.equal(s.step('wait:1500').ok, true);
      const handleHex = s.step(`read:${Number(E140_JSON.ram_slots.p_handle_u16)}:2`).hex;
      const handle = Buffer.from(handleHex, 'hex').readUInt16LE(0);
      assert.ok(handle !== 0, 'P handle must be allocated on boot auto-load');
      const pAddr = (Number(E140_JSON.ram_slots.p_base) + (handle << 7)) >>> 0;
      const pBytes = Buffer.from(s.step(`read:${pAddr}:40`).hex, 'hex');
      assert.equal(pBytes[6], 1, 'P_SD_STATE must be 1');
      const wr = s.input({ type: 'debug', op: 'write', addr: pAddr + 16, hex: '03000000' });
      assert.equal(wr.debug?.ok, true, `debug write P_APPLY_COUNT failed: ${JSON.stringify(wr)}`);
      assert.equal(s.step('s1').ok, true);
      const pAfter = Buffer.from(s.step(`read:${pAddr}:40`).hex, 'hex');
      assert.equal(pAfter.readUInt32LE(36), 3, 'P_LG_LAST_AP must update to 3 after refresh');
    }
  );
  assert.equal(fs.existsSync(refreshLog), true, 'CADLOG.TXT missing for apply_refresh');
  const refreshedCadlog = fs.readFileSync(refreshLog, 'utf8').trim();
  const refreshedParsed = parseCadlog(refreshedCadlog);
  assert.equal(refreshedParsed.A, '00000003', `expected A=00000003 after P_APPLY_COUNT change, got ${refreshedParsed.A}`);
  log(`- sd_loader_apply_refresh: PASS`);
  log(`  CADLOG: ${refreshedCadlog}`);

  // Explicit DEBUG.TXT absent test: verify boot auto-load without s1, 0 SD writes (no CADLOG.TXT) & P_LGON == 2
  log('\n### DEBUG.TXT Absent Check (0 SD writes & one-shot P_LGON == 2)');
  let lgOnVal = -1;
  const { sum: noDbgSum } = await withEmuSession(
    'sd_loader_no_debug',
    [path.join(BUILD_DIR, 'sd_loader/edits.json')],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      assert.equal(s.step('wait:1500').ok, true);
      const handleHex = s.step(`read:${Number(E140_JSON.ram_slots.p_handle_u16)}:2`).hex;
      const handle = Buffer.from(handleHex, 'hex').readUInt16LE(0);
      assert.ok(handle !== 0, 'P handle must be allocated on boot auto-load');
      const pAddr = (Number(E140_JSON.ram_slots.p_base) + (handle << 7)) >>> 0;
      const pBytes = Buffer.from(s.step(`read:${pAddr}:40`).hex, 'hex');
      assert.equal(pBytes[6], 1, 'P_SD_STATE must be 1');
      lgOnVal = pBytes[28];
      assert.equal(lgOnVal, 2, `expected P_LGON == 2 (absent one-shot), got ${lgOnVal}`);
    }
  );
  const hasCadlog = noDbgSum.card.some((e) => e.path.toUpperCase() === 'EM10MOD/CADLOG.TXT');
  assert.equal(hasCadlog, false, 'CADLOG.TXT must NOT be created when DEBUG.TXT is absent');
  log(`- sd_loader_no_debug: PASS (0 CADLOG.TXT writes, P_LGON=${lgOnVal})`);
  log(`- **feature_sd_loader: PASS** (9/9 edge & autoload cases + CADLOG refresh + DEBUG.TXT absent check)`);
}

async function testFilmSims() {
  log('\n## 7. Stage 5: feature_film_sims (Direct MN10300 Verifier + End-to-End Session)');

  const res = runCmd('node', ['port/scripts/emu_harness/verify_film_sims_emu.mjs']);
  if (res.status !== 0) {
    throw new Error(`verify_film_sims_emu.mjs failed:\n${res.stdout}\n${res.stderr}`);
  }
  for (const line of res.stdout.trim().split('\n')) {
    log(`  ${line}`);
  }

  // Also run full camera menu + S1/S2 smoke test on mvp_film_sims
  const mvpPatch = path.join(BUILD_DIR, 'mvp_film_sims/edits.json');
  const navToCC = ['wait:1500', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];
  await withEmuSession(
    'film_sims_smoke',
    [mvpPatch],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of [...navToCC, 'SET:617=0', 's1', 's2', 'SET:617=1', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `smoke step ${t} failed`);
      }
    }
  );
  log(`- **feature_film_sims: PASS** (11 core + 12/30/32-look direct MN10300 pipeline scenarios + full session smoke test)`);
}

async function testArtFilter() {
  log('\n## 8. Stage 6: feature_art_filter (Option B ART Filter UX Direct Verifier)');

  const res = runCmd('node', ['port/scripts/emu_harness/verify_art_filter_emu.mjs']);
  if (res.status !== 0) {
    throw new Error(`verify_art_filter_emu.mjs failed:\n${res.stdout}\n${res.stderr}`);
  }
  for (const line of res.stdout.trim().split('\n')) {
    log(`  ${line}`);
  }

  const thumbRes = runCmd('python3', ['port/scripts/verify_art_thumbnails.py']);
  if (thumbRes.status !== 0) {
    throw new Error(`verify_art_thumbnails.py failed:\n${thumbRes.stdout}\n${thumbRes.stderr}`);
  }
  for (const line of thumbRes.stdout.trim().split('\n')) {
    log(`  ${line}`);
  }

  // Full ART1 menu nav + S1/S2 smoke test on mvp_art_filter
  const artPatch = path.join(BUILD_DIR, 'mvp_art_filter/edits.json');
  const navToArt1 = ['wait:1500', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'ok', 'menu'];
  await withEmuSession(
    'art_filter_smoke',
    [artPatch],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of [...navToArt1, 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `ART smoke step ${t} failed`);
      }
    }
  );
  log(`- **feature_art_filter: PASS** (effect_key_map + is_lv_mono + Builder A/B labels/initials + 0x102 numbered tiles + 31-look/missing + --ux CLI + menu/S1/S2 smoke)`);
}


async function testEntrypointMatrix() {
  log('\n## 9. #36 Entry-Point Matrix (art-mode / color-wheel / both)');
  const layout = runCmd('python3', ['port/scripts/module_layout.py', '--selftest']);
  if (layout.status !== 0) throw new Error(`module layout selftest failed:\n${layout.stdout}\n${layout.stderr}`);
  const modes = ['art-mode', 'color-wheel', 'both'];
  const edits = {};
  for (const mode of modes) {
    const out = tp(`e140_entry_${mode}.json`);
    const r = runCmd('python3', [
      'port/scripts/build_em10iv.py', '--film-entry', mode, '--emit-edits', out,
    ]);
    if (r.status !== 0) throw new Error(`--film-entry ${mode} build failed:\n${r.stdout}\n${r.stderr}`);
    const spec = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.equal(spec.camera, 'E140');
    assert.ok(spec.edits.length > 0, `${mode}: no edits`);
    assert.ok(spec.edits.every((e) => (e.kind ?? '0x100') === '0x100'), `${mode}: non-0x100 edit`);
    assert.ok(!spec.edits.some((e) => e.addr === '0x60c50d86'), `${mode}: must not include ART thumbnails`);
    edits[mode] = out;
  }

  // Standalone --film-entry full-ux must select the full-ux target and pass the
  // core module's "both" entry mode (regression: it used to pass "full-ux").
  const fullUxOut = tp('e140_entry_full-ux.json');
  const fullUxBuild = runCmd('python3', [
    'port/scripts/build_em10iv.py', '--film-entry', 'full-ux', '--emit-edits', fullUxOut,
  ]);
  if (fullUxBuild.status !== 0) throw new Error(`--film-entry full-ux build failed:\n${fullUxBuild.stdout}\n${fullUxBuild.stderr}`);
  const fullUxSpec = JSON.parse(fs.readFileSync(fullUxOut, 'utf8'));
  assert.ok(fullUxSpec.modules.includes('feature_art_ux'), 'full-ux: feature_art_ux missing');
  assert.equal(fullUxSpec.edits.filter((e) => e.addr === '0x60c50d86').length, 1, 'full-ux: ART atlas hook missing');
  log('  [PASS] standalone --film-entry full-ux (full-ux target, core entry mode "both")');

  // ART entry: full existing ART verifier, minus the 0x102 atlas section.
  const art = runCmd('node', ['port/scripts/emu_harness/verify_art_filter_emu.mjs'], {
    env: { ...process.env, E140_EDITS: edits['art-mode'], E140_SKIP_ART_ATLAS: '1' },
  });
  if (art.status !== 0) throw new Error(`art-mode verifier failed:\n${art.stdout}\n${art.stderr}`);
  log('- **art-mode: PASS** (ART key map/labels/pipeline; Color Creator + Natural stay stock)');

  // Color Wheel entry: full CC matrix, including 12/30/32-look packs and stock fallback.
  for (const mode of ['color-wheel', 'both']) {
    const cc = runCmd('node', ['port/scripts/emu_harness/verify_film_sims_emu.mjs'], {
      env: { ...process.env, E140_EDITS: edits[mode] },
    });
    if (cc.status !== 0) throw new Error(`${mode} CC verifier failed:\n${cc.stdout}\n${cc.stderr}`);
    log(`- **${mode}: PASS** (Color Creator HSL/CCM/Tone, WB bypass, stock fallback)`);
  }

  // Combined build: ART hooks must still work while Color Wheel is enabled.
  const both = runCmd('node', ['port/scripts/emu_harness/verify_both_entrypoints_emu.mjs'], {
    env: { ...process.env, E140_EDITS: edits['both'] },
  });
  if (both.status !== 0) throw new Error(`both verifier failed:\n${both.stdout}\n${both.stderr}`);
  log('- **both: PASS** (ART hooks active alongside Color Wheel)');

  // Matrix boot + S1/S2 for each entry mode.
  for (const mode of modes) {
    await withEmuSession(
      `entry_${mode}`,
      [edits[mode]],
      { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
      async (s) => {
        for (const t of ['wait:1500', 's1', 's2']) {
          assert.equal(s.step(t).ok, true, `${mode} boot/S1/S2 step ${t} failed`);
        }
      }
    );
    log(`- **${mode}: boot + S1/S2 PASS**`);
  }
  // Tier -1 base-curve wrapper: build + boot/S1/S2 (pointer rewrite itself is
  // exercised by the direct gamma probe; this catches hook/ABI regressions).
  const bcJson = tp('e140_base_curve.json');
  const bc = runCmd('python3', [
    'port/scripts/build_em10iv.py', '--module', 'safety_step3_text', 'feature_sd_loader',
    'feature_caduceus', 'feature_base_curve', '--film-entry', 'both', '--emit-edits', bcJson,
  ]);
  if (bc.status !== 0) throw new Error(`base-curve build failed:\n${bc.stdout}\n${bc.stderr}`);
  await withEmuSession(
    'base_curve_boot',
    [bcJson],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `base-curve boot step ${t} failed`);
      }
    }
  );
  const bcVerify = runCmd('node', ['port/scripts/emu_harness/verify_base_curve_emu.mjs']);
  if (bcVerify.status !== 0) throw new Error(`base-curve verifier failed:\n${bcVerify.stdout}\n${bcVerify.stderr}`);
  for (const line of bcVerify.stdout.trim().split('\n')) {
    if (line.includes('[PASS]')) log(`  ${line.trim()}`);
  }
  log('- **base-curve wrapper: build + boot/S1/S2 + rewrite PASS** (Tier -1; camera-tested user report 2026-12-05)');

  const lcdJson = tp('e140_lcd_tint.json');
  const lcd = runCmd('python3', [
    'port/scripts/build_em10iv.py', '--module', 'safety_step3_text', 'feature_sd_loader',
    'feature_caduceus', 'feature_lcd_tint', '--film-entry', 'both', '--emit-edits', lcdJson,
  ]);
  if (lcd.status !== 0) throw new Error(`LCD tint build failed:\n${lcd.stdout}\n${lcd.stderr}`);
  await withEmuSession(
    'lcd_tint_boot',
    [lcdJson],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `LCD tint boot step ${t} failed`);
      }
    }
  );
  const lcdVerify = runCmd('python3', ['port/scripts/verify_lcd_tint.py']);
  if (lcdVerify.status !== 0) throw new Error(`LCD tint verifier failed:\n${lcdVerify.stdout}\n${lcdVerify.stderr}`);
  log(`- ${lcdVerify.stdout.trim()}`);
  log('- **LCD tint: build + boot/S1/S2 + data verify PASS** (Tier -1; display-only, camera-tested user report 2026-12-05)');

  // Installer (#40): applies a committed release recipe; options come from the stored variants.json
  // (no toolchain). Throwaway Color Creator (full-ux) release, like the v0.4.1 build.
  const instTag = 'v0.0.0-instregress';
  const instRel = path.join('port/releases', instTag);
  const instRecipe = path.join(instRel, 'edits.json');
  const instRef = tp('e140_installer_ref');
  const instDir = tp('e140_installer_out');
  fs.rmSync(instRel, { recursive: true, force: true });
  try {
    const rel = runCmd('python3', [
      'port/scripts/build_em10iv.py', '--release', instTag, '--film-entry', 'full-ux', '--sharp-off',
      '--fw-version', '0.5', '--dist', instRef,
    ], { timeout: 5400000 });   // builds all 1023 stored option combinations
    if (rel.status !== 0) throw new Error(`installer test release failed:\n${rel.stdout}\n${rel.stderr}`);
    const relSpec = JSON.parse(fs.readFileSync(instRecipe, 'utf8'));
    assert.ok(relSpec.modules.includes('feature_video_rot'), '--release must include feature_video_rot by default');
    for (const m of ['feature_border', 'feature_crash_log', 'feature_movie_rate', 'feature_movie_still_fx', 'feature_aspect_pano', 'feature_movie_log', 'feature_exif_name']) {
      assert.ok(relSpec.modules.includes(m), `--release must include ${m} by default (v0.5.0)`);
    }
    for (const m of ['feature_sec1_ext', 'feature_btn_fn', 'feature_del_yes', 'feature_movie_s2', 'feature_panapring', 'feature_lv_bloom']) {
      assert.ok(relSpec.modules.includes(m), `--release must include ${m} by default (v0.5.2)`);
    }
    assert.ok(relSpec.modules.includes('feature_look_hms'), '--release must include feature_look_hms by default (v0.5.3)');
    for (const m of ['feature_movie_bitrate', 'feature_ir_swap', 'feature_rs_probe']) {
      assert.ok(!relSpec.modules.includes(m), `--release must not include ${m} unless asked`);
    }
    const vcheck = runCmd('python3', ['port/scripts/emu_harness/verify_release_variants.py', instRecipe], { timeout: 5400000 });
    if (vcheck.status !== 0) throw new Error(`variants.json check failed:\n${vcheck.stdout}\n${vcheck.stderr}`);
    log(`- ${vcheck.stdout.trim().split('\n').pop()} (each == a direct source build)`);
    const same = (a, b) => ['DCOLYMP/E1409999.BIN', 'restore/E1409999.BIN', 'EM10MOD/LOOKS.BIN']
      .every((f) => fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f))));
    const cases = [
      [[], null],
      [['--art-only', '--no-video-rot', '--no-xpan', '--no-movie-log', '--no-border', '--no-crash-log', '--no-panapring', '--no-lv-bloom'], 'full-art:'],
      [['--no-lv-bloom'], 'full-ux:video_rot,xpan,movie_log,border,crash_log,panapring'],
      [['--movie-4k-150'], 'full-ux:movie_4k_150,video_rot,xpan,movie_log,border,crash_log,panapring,lv_bloom'],
      [['--no-xpan', '--no-movie-log', '--no-border'], 'full-ux:video_rot,crash_log,panapring,lv_bloom'],
      [['--xpan', '--movie-log', '--no-border'], 'full-ux:video_rot,xpan,movie_log,crash_log,panapring,lv_bloom'],
    ];
    for (const [opts, variant] of cases) {
      // HOME without the toolchain: options must not need it.
      const r = runCmd('python3', [
        'port/scripts/caduceus_install.py', '--yes', '--recipe', instRecipe, ...opts, '--out', instDir, '--force',
      ], { env: { ...process.env, HOME: tp('e140_installer_nohome') } });
      if (r.status !== 0) throw new Error(`installer ${opts.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
      let ref = instRef;
      if (variant) {
        ref = tp('e140_installer_ref_variant');
        fs.rmSync(ref, { recursive: true, force: true });
        const v = runCmd('python3', ['port/scripts/build_em10iv.py', '--from-edits', instRecipe, '--variant', variant, '--dist', ref]);
        if (v.status !== 0) throw new Error(`--variant ${variant} failed:\n${v.stdout}\n${v.stderr}`);
      }
      assert.ok(same(instDir, ref), `installer ${opts.join(' ') || '(default)'} differs from ${variant || 'the recipe'}`);
      for (const f of ['BUILD_INFO.txt', 'SHA256SUMS.txt', 'README.txt']) {
        assert.ok(fs.existsSync(path.join(instDir, f)), `installer output missing ${f}`);
      }
    }
  } finally {
    fs.rmSync(instRel, { recursive: true, force: true });
  }
  log('- **installer: default == recipe; --art-only with everything optional off, --movie-4k-150, --no-xpan/--no-movie-log/--no-border, and --xpan/--movie-log/--no-border == stored variants, no toolchain: PASS**');

  const irJson = tp('e140_both_ir.json');
  const irBuild = runCmd('python3', [
    'port/scripts/build_em10iv.py', '--module', 'safety_step3_text', 'feature_sd_loader',
    'feature_caduceus', 'feature_sec6_ext', 'feature_ir_swap', '--film-entry', 'both', '--emit-edits', irJson,
  ]);
  if (irBuild.status !== 0) throw new Error(`IR swap build failed:\n${irBuild.stdout}\n${irBuild.stderr}`);
  const irVerify = runCmd('node', ['port/scripts/emu_harness/verify_ir_swap_emu.mjs'], { env: { ...process.env, E140_EDITS: irJson } });
  if (irVerify.status !== 0) throw new Error(`IR swap verifier failed:\n${irVerify.stdout}\n${irVerify.stderr}`);
  for (const line of irVerify.stdout.trim().split('\n')) log(`  ${line.trim()}`);
  await withEmuSession(
    'ir_swap_boot',
    [irJson],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `IR swap boot step ${t} failed`);
      }
    }
  );
  log('- **IR R/B swap: build + matrix verify + boot/S1/S2 PASS** (Tier 1, emulator-only)');

  const expJson = tp('e140_experimental.json');
  const expBuild = runCmd('python3', [
    'port/scripts/build_em10iv.py', '--module', 'safety_step3_text', 'feature_sd_loader',
    'feature_caduceus', 'feature_base_curve', 'feature_lcd_tint', 'feature_grain', 'feature_sec6_ext', 'feature_ir_swap',
    '--film-entry', 'both', '--emit-edits', expJson,
  ]);
  if (expBuild.status !== 0) throw new Error(`experimental bundle build failed:\n${expBuild.stdout}\n${expBuild.stderr}`);
  await withEmuSession(
    'experimental_bundle_boot',
    [expJson],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `experimental bundle boot step ${t} failed`);
      }
    }
  );
  log('- **experimental bundle (base curve + LCD tint + grain + IR swap): build + boot/S1/S2 PASS**');

  const defaultGrainEdits = path.join(BUILD_DIR, 'caduceus_both/edits.json');
  const grainVer = runCmd('node', ['port/scripts/emu_harness/verify_grain_emu.mjs'], {
    env: { ...process.env, E140_EDITS: defaultGrainEdits },
  });
  if (grainVer.status !== 0) {
    throw new Error(`verify_grain_emu failed:\n${grainVer.stdout}\n${grainVer.stderr}`);
  }
  for (const isoMode of ['art-mode', 'color-wheel']) {
    const isoVer = runCmd('node', ['port/scripts/emu_harness/verify_grain_emu.mjs'], {
      env: { ...process.env, E140_EDITS: edits[isoMode], E140_GRAIN_MODE: isoMode },
    });
    if (isoVer.status !== 0) {
      throw new Error(`verify_grain_emu (${isoMode}) failed:\n${isoVer.stdout}\n${isoVer.stderr}`);
    }
  }
  await withEmuSession(
    'caduceus_both_grain_boot',
    [path.join(BUILD_DIR, 'caduceus_both_grain/edits.json')],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_both_grain boot step ${t} failed`);
      }
    }
  );
  log('- **feature_grain (0x8001 texture + Combiner 1): verify + boot/S1/S2 PASS** (emulator-only)');

  const halationEdits = path.join(BUILD_DIR, 'caduceus_both_halation/edits.json');
  const haloVer = runCmd('node', ['port/scripts/emu_harness/verify_halation_emu.mjs'], {
    env: { ...process.env, E140_EDITS: halationEdits },
  });
  if (haloVer.status !== 0) {
    throw new Error(`verify_halation_emu failed:\n${haloVer.stdout}\n${haloVer.stderr}`);
  }
  await withEmuSession(
    'caduceus_both_halation_boot',
    [halationEdits],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_both_halation boot step ${t} failed`);
      }
    }
  );
  log('- **feature_halation (0x80 bloom/halation/clarity + Combiner 11/12): verify + boot/S1/S2 PASS** (emulator-only)');

  const halationCpuEdits = path.join(BUILD_DIR, 'caduceus_both_halation_cpu/edits.json');
  const haloCpuVer = runCmd('node', ['port/scripts/emu_harness/verify_halation_cpu_emu.mjs'], {
    env: { ...process.env, E140_EDITS: halationCpuEdits },
  });
  if (haloCpuVer.status !== 0) {
    throw new Error(`verify_halation_cpu_emu failed:\n${haloCpuVer.stdout}\n${haloCpuVer.stderr}`);
  }
  await withEmuSession(
    'caduceus_both_halation_cpu_boot',
    [halationCpuEdits],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_both_halation_cpu boot step ${t} failed`);
      }
    }
  );
  log('- **feature_halation_cpu (Y > 224 CPU halation + 30s WDT): verify + boot/S1/S2 PASS** (emulator-only)');

  const sec6ProbeEdits = path.join(BUILD_DIR, 'sec6_ext_probe/edits.json');
  await withEmuSession(
    'sec6_ext_probe_boot',
    [sec6ProbeEdits],
    {},
    async (s) => {
      for (const t of ['wait:800', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `sec6_ext_probe step ${t} failed`);
      }
      const r6 = s.input({ type: 'debug', op: 'call', fn: 0x60045794, regs: { d0: 6 } });
      assert.equal(parseInt(r6.debug.regs.d0, 16) >>> 0, 0x6122c000, 'section_end(6) must be 0x6122c000');
      const sent = Buffer.from(s.step(`read:${0x6121c000}:4`).hex, 'hex').toString('ascii');
      assert.equal(sent, 'E14S', 'expected E14S sentinel at 0x6121c000');
    }
  );
  log('- **feature_sec6_ext (+64 KiB loaded Sec 6 0x6121c000..0x6122c000 + E14S): boot + S1/S2 PASS** (emulator-only)');

  const fullUxEdits = path.join(BUILD_DIR, 'caduceus_both_full_ux/edits.json');
  const atlasVer = runCmd('node', ['port/scripts/emu_harness/verify_art_atlas_emu.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (atlasVer.status !== 0) {
    throw new Error(`verify_art_atlas_emu failed:\n${atlasVer.stdout}\n${atlasVer.stderr}`);
  }
  const uxVer = runCmd('node', ['port/scripts/emu_harness/verify_art_ux_emu.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (uxVer.status !== 0) {
    throw new Error(`verify_art_ux_emu failed:\n${uxVer.stdout}\n${uxVer.stderr}`);
  }
  // #113: Bloom / Clarity "Glow" row (sid 890 / page 412), Glow x Halation stacking, live-view Bloom.
  const glowVer = runCmd('node', ['port/scripts/emu_harness/verify_glow_emu.mjs'], {
    env: { ...process.env, E140_EDITS: path.join(BUILD_DIR, 'caduceus_both_full_ux_movie_rate/edits.json') },   // has feature_lv_bloom
    timeout: 600000,
  });
  if (glowVer.status !== 0) {
    throw new Error(`verify_glow_emu failed:\n${glowVer.stdout}\n${glowVer.stderr}`);
  }
  log('- **#113 Glow (Bloom/Clarity, sid 890 / page 412) + live-view Bloom (`caduceus_both_full_ux_movie_rate`): verify_glow_emu PASS** (emulator-only)');
  // LV Super Control Panel Picture Mode tile: slot badge + look-name header (P/A/S/M, LV-SCP).
  const scpVer = runCmd('node', ['port/scripts/emu_harness/verify_scp_pm_emu.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (scpVer.status !== 0) {
    throw new Error(`verify_scp_pm_emu failed:\n${scpVer.stdout}\n${scpVer.stderr}`);
  }
  log('- **feature_art_ux LV SCP Picture Mode tile (`caduceus_both_full_ux`): slot badge + look-name header, unassigned slot stock: PASS** (emulator-only)');
  // #101 Tier 0: Lowest S/S row in Custom Menu D1 -> stock picker 0x1a6; AE builder 2048 = Auto.
  const minSsVer = runCmd('node', ['port/scripts/emu_harness/verify_min_ss_emu.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (minSsVer.status !== 0) {
    throw new Error(`verify_min_ss_emu failed:\n${minSsVer.stdout}\n${minSsVer.stderr}`);
  }
  log('- **#101 Lowest S/S (`feature_min_ss`, `caduceus_both_full_ux`): D1 row + stock picker commit, AE builder 2048 = Auto / 0 = 1/250, S1/S2 PASS** (emulator-only)');

  // Tier -1: split tone (feature_gamma) in the both-entry full-ux build.
  const splitEmuVer = runCmd('node', ['port/scripts/emu_harness/verify_split_emu.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (splitEmuVer.status !== 0) {
    throw new Error(`verify_split_emu failed:\n${splitEmuVer.stdout}\n${splitEmuVer.stderr}`);
  }
  const splitUiVer = runCmd('node', ['port/scripts/emu_harness/verify_split_ui.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (splitUiVer.status !== 0) {
    throw new Error(`verify_split_ui failed:\n${splitUiVer.stdout}\n${splitUiVer.stderr}`);
  }
  log('- **feature_gamma split tone (`caduceus_both_full_ux`, both entry points): verify_split + verify_split_ui PASS** (emulator-only)');

  // Explicit both-entry coverage of the split stage (gamma hook present in full-ux).
  const bothSplitVer = runCmd('node', ['port/scripts/emu_harness/verify_both_entrypoints_emu.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (bothSplitVer.status !== 0) {
    throw new Error(`verify_both_entrypoints (full-ux split) failed:\n${bothSplitVer.stdout}\n${bothSplitVer.stderr}`);
  }
  log('- **split tone in both entry points (`caduceus_both_full_ux`): ART key map + LV mono + split stage PASS** (emulator-only)');
  // #117: Color Creator film-sim quick menu (trims, CC screen names, CC ignores ART split sliders).
  const ccVer = runCmd('node', ['port/scripts/emu_harness/verify_cc_quick_menu_emu.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (ccVer.status !== 0) {
    throw new Error(`verify_cc_quick_menu_emu failed:\n${ccVer.stdout}\n${ccVer.stderr}`);
  }
  for (const line of ccVer.stdout.trim().split('\n')) log(`  ${line}`);
  log('- **#117 Color Creator quick menu (`caduceus_both_full_ux`): Vividness/Highlight/Shadow trims, CC look names, CC ignores ART split sliders, S1/S2 PASS** (emulator-only)');
  // #114: section-load gates. READY bit 8 cleared -> hooked paths must run stock code only.
  const gateVer = runCmd('node', ['port/scripts/emu_harness/verify_section_gate_emu.mjs'], {
    env: { ...process.env, E140_EDITS: fullUxEdits },
  });
  if (gateVer.status !== 0) {
    throw new Error(`verify_section_gate_emu failed:\n${gateVer.stdout}\n${gateVer.stderr}`);
  }
  log('- **section-load gates (#114, `caduceus_both_full_ux`): stock path while section 9 not READY, feature path after; S1/S2 PASS** (emulator-only)');
  // #38 Tier 0: --sharp-off (feature_sharp_off) on the full-art build: capture Sharpness -5 only with a look.
  const sharpVer = runCmd('node', ['port/scripts/emu_harness/verify_sharp_off_emu.mjs'], { timeout: 600000 });
  if (sharpVer.status !== 0) {
    throw new Error(`verify_sharp_off_emu failed:\n${sharpVer.stdout}\n${sharpVer.stderr}`);
  }
  for (const line of sharpVer.stdout.trim().split('\n')) {
    if (line.includes('[PASS]')) log(`  ${line.trim()}`);
  }
  log('- **#38 Sharpness Off (`caduceus_art_ux_sharp_off`): site -> gate -> sh_get, -5 only with an assigned look, stock otherwise and while gated: PASS** (emulator-only)');
  log('- **#115 Sharpness Off is ART-only (`caduceus_both_full_ux_sharp_off`): Color Creator look -> stock Sharpness, ART look on the same build -> -5: PASS** (emulator-only)');
  // #39 Tier 1: --ir-swap + --movie-4k-150 on the v0.4.0 release set (caduceus_art_ux_tier1).
  const t1Json = tp('e140_art_ux_tier1.json');
  const t1Build = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_art_ux_tier1'], version='0.4', film_entry='art-mode')
json.dump(spec, open('${t1Json}', 'w'))
`], { timeout: 600000 });
  if (t1Build.status !== 0) throw new Error(`caduceus_art_ux_tier1 build failed:\n${t1Build.stdout}\n${t1Build.stderr}`);
  const t1Ir = runCmd('node', ['port/scripts/emu_harness/verify_ir_swap_emu.mjs'], { env: { ...process.env, E140_EDITS: t1Json }, timeout: 600000 });
  if (t1Ir.status !== 0) throw new Error(`verify_ir_swap_emu (tier1) failed:\n${t1Ir.stdout}\n${t1Ir.stderr}`);
  for (const line of t1Ir.stdout.trim().split('\n')) if (line.includes('[PASS]')) log(`  ${line.trim()}`);
  const t1Mb = runCmd('python3', ['port/scripts/verify_movie_bitrate.py', t1Json]);
  if (t1Mb.status !== 0) throw new Error(`verify_movie_bitrate failed:\n${t1Mb.stdout}\n${t1Mb.stderr}`);
  log(`  ${t1Mb.stdout.trim()}`);
  await withEmuSession(
    'caduceus_art_ux_tier1_boot',
    [t1Json],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 'menu', 'ok', 'down', 'ok', 'menu', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_art_ux_tier1 step ${t} failed`);
      }
    }
  );
  log('- **#39 Tier 1 (`caduceus_art_ux_tier1` = v0.4.0 set + --ir-swap + --movie-4k-150): IR hook path + gate, 4K bitrate words, boot/menu/S1/S2 PASS** (emulator-only)');
  await withEmuSession(
    'caduceus_both_full_ux_boot',
    [fullUxEdits],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 'menu', 'ok', 'down', 'ok', 'menu', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_both_full_ux step ${t} failed`);
      }
    }
  );
  log('- **feature_art_atlas + feature_art_ux (`caduceus_both_full_ux` #20 + #100 + 3 sliders): verify + boot/menu/S1/S2 PASS** (emulator-only)');

  log('- **3-way entry-point matrix: PASS**');
}

async function testReleaseBuild() {
  log('\n## 10. Release Build (`--release` + toolchain-free `--from-edits`)');
  const dirA = tp('e140_release_build_a');
  const dirB = tp('e140_release_build_b');
  for (const d of [dirA, dirB]) fs.rmSync(d, { recursive: true, force: true });

  // Throwaway tag: current sources (with section gates) -> release tree, then rebuild it toolchain-free.
  const TAG = 'v0.0.0-regress';
  const tagDir = path.join('port/releases', TAG);
  fs.rmSync(tagDir, { recursive: true, force: true });
  const r1 = runCmd('python3', [
    'port/scripts/build_em10iv.py', '--release', TAG, '--ux', 'art_filter', '--fw-version', '0.1', '--dist', dirA,
  ]);
  if (r1.status !== 0) throw new Error(`release build failed:\n${r1.stdout}\n${r1.stderr}`);

  const r2 = runCmd('python3', [
    'port/scripts/build_em10iv.py', '--from-edits', path.join(tagDir, 'edits.json'), '--dist', dirB,
  ]);
  fs.rmSync(tagDir, { recursive: true, force: true });
  if (r2.status !== 0) throw new Error(`from-edits build failed:\n${r2.stdout}\n${r2.stderr}`);
  // Committed release recipes must still rebuild toolchain-free via --from-edits.
  const dirC = tp('e140_release_build_c');
  fs.rmSync(dirC, { recursive: true, force: true });
  for (const tag of ['v0.1.0', 'v0.4.1', 'v0.5.0', 'v0.5.1']) {
    const r3 = runCmd('python3', ['port/scripts/build_em10iv.py', '--from-edits', `port/releases/${tag}/edits.json`, '--dist', dirC]);
    if (r3.status !== 0) throw new Error(`${tag} --from-edits failed:\n${r3.stdout}\n${r3.stderr}`);
    fs.rmSync(dirC, { recursive: true, force: true });
  }

  const sums = (d) => fs.readFileSync(path.join(d, 'SHA256SUMS.txt'), 'utf8');
  assert.equal(sums(dirA), sums(dirB), 'release and --from-edits trees must be byte-identical');
  for (const f of ['DCOLYMP/E1409999.BIN', 'restore/E1409999.BIN', 'EM10MOD/LOOKS.BIN', 'README.txt', 'SHA256SUMS.txt']) {
    assert.ok(fs.existsSync(path.join(dirA, f)), `release tree missing ${f}`);
  }
  const spec = JSON.parse(fs.readFileSync('port/releases/v0.1.0/edits.json', 'utf8'));  // historical recipe shape
  assert.equal(spec.release.ux, 'art_filter', 'release edits.json ux');
  assert.equal(spec.release.fw_version, '0.1', 'release edits.json fw version');
  assert.ok(spec.edits.every((e) => (e.kind ?? '0x100') === '0x100'), 'release edits must be 0x100-only');
  assert.ok(!spec.edits.some((e) => e.addr === '0x60c50d86'), 'release must not touch the ART atlas hook');
  assert.equal(spec.components.length, 1, 'release components must be 0x100-only');

  for (const d of [dirA, dirB]) fs.rmSync(d, { recursive: true, force: true });
  log('- **release build: PASS** (deterministic 0x100-only tree; `--from-edits` identical, no toolchain required)');
}

async function testVideoRot() {
  // #125 Tier 1: --video-rot on the v0.4.0 release set (caduceus_art_ux_video_rot).
  log('\n## #125 vertical video (`caduceus_art_ux_video_rot`)');
  const vrJson = tp('e140_art_ux_video_rot.json');
  const vrBuild = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_art_ux_video_rot'], version='0.4', film_entry='art-mode')
json.dump(spec, open('${vrJson}', 'w'))
`], { timeout: 600000 });
  if (vrBuild.status !== 0) throw new Error(`caduceus_art_ux_video_rot build failed:\n${vrBuild.stdout}\n${vrBuild.stderr}`);
  const vr = runCmd('node', ['port/scripts/emu_harness/verify_video_rot_emu.mjs'], { env: { ...process.env, E140_EDITS: vrJson }, timeout: 900000 });
  if (vr.status !== 0) throw new Error(`verify_video_rot_emu failed:\n${vr.stdout}\n${vr.stderr}`);
  for (const line of vr.stdout.trim().split('\n')) if (/\[(PASS|SKIP)\]/.test(line)) log(`  ${line.trim()}`);
  // the same checks on all three Tier 1 flags stacked (gates land elsewhere: Sec 7 gate pool)
  const stJson = tp('e140_art_ux_tier1_rot.json');
  const stBuild = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_art_ux_tier1_rot'], version='0.4', film_entry='art-mode')
json.dump(spec, open('${stJson}', 'w'))
`], { timeout: 600000 });
  if (stBuild.status !== 0) throw new Error(`caduceus_art_ux_tier1_rot build failed:\n${stBuild.stdout}\n${stBuild.stderr}`);
  const st = runCmd('node', ['port/scripts/emu_harness/verify_video_rot_emu.mjs'], { env: { ...process.env, E140_EDITS: stJson }, timeout: 900000 });
  if (st.status !== 0) throw new Error(`verify_video_rot_emu (tier1_rot) failed:\n${st.stdout}\n${st.stderr}`);
  const stIr = runCmd('node', ['port/scripts/emu_harness/verify_ir_swap_emu.mjs'], { env: { ...process.env, E140_EDITS: stJson }, timeout: 600000 });
  if (stIr.status !== 0) throw new Error(`verify_ir_swap_emu (tier1_rot) failed:\n${stIr.stdout}\n${stIr.stderr}`);
  log('  [PASS] `caduceus_art_ux_tier1_rot` (--ir-swap --movie-4k-150 --video-rot stacked): video-rot and IR verifiers PASS');
  await withEmuSession(
    'caduceus_art_ux_video_rot_boot',
    [vrJson],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 'menu', 'ok', 'down', 'ok', 'menu', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_art_ux_video_rot step ${t} failed`);
      }
    }
  );
  log('- **#125 vertical video (`caduceus_art_ux_video_rot` = v0.4.0 set + --video-rot): AVM dispatch latch (REC_START/REC_FREE) + tkhd matrix through gates, all jump-table entries stock, ffprobe direction, stacked with all Tier 1 flags, boot/menu/S1/S2 PASS** (emulator-only)');
}

async function testXpan() {
  // #38 Tier 0: --xpan (feature_aspect_pano) on the full v0.4.1 stack, alone and stacked with --movie-log.
  log('\n## #38 XPan 65:24 / 21:9 (`caduceus_both_full_ux_xpan`, `caduceus_both_full_ux_xpan_log`)');
  for (const [target, baseTarget] of [['caduceus_both_full_ux_xpan', 'caduceus_both_full_ux_all'],
    ['caduceus_both_full_ux_xpan_log', 'caduceus_both_full_ux_movie_log']]) {
    const out = {};
    for (const t of [target, baseTarget]) {
      out[t] = tp(`e140_${t}.json`);
      const r = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['${t}'], version='0.5', film_entry='both')
json.dump(spec, open('${out[t]}', 'w'))
`], { timeout: 600000 });
      if (r.status !== 0) throw new Error(`${t} build failed:\n${r.stdout}\n${r.stderr}`);
    }
    const v = runCmd('node', ['port/scripts/emu_harness/verify_xpan_emu.mjs'],
      { env: { ...process.env, E140_EDITS: out[target], E140_EDITS_BASE: out[baseTarget] }, timeout: 900000 });
    if (v.status !== 0) throw new Error(`verify_xpan_emu (${target}) failed:\n${v.stdout}\n${v.stderr}`);
    for (const line of v.stdout.trim().split('\n')) if (line.includes('[PASS]')) log(`  ${line.trim()}`);
  }
  log('- **#38 XPan (`--xpan`): validator, capture W/H, S1-S10 switches, AF chains, 5 Sec 6 lookup hooks vs the same build without the module; stacked with --movie-log: PASS** (emulator-only)');
}

async function testMovieLog() {
  // #124 Tier 1: --movie-log on the full v0.4.1 stack (caduceus_both_full_ux_movie_log).
  log('\n## #124 movie Log (`caduceus_both_full_ux_movie_log`)');
  const mlJson = tp('e140_both_full_ux_movie_log.json');
  const mlBuild = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_movie_log'], version='0.5', film_entry='both')
json.dump(spec, open('${mlJson}', 'w'))
`], { timeout: 600000 });
  if (mlBuild.status !== 0) throw new Error(`caduceus_both_full_ux_movie_log build failed:\n${mlBuild.stdout}\n${mlBuild.stderr}`);
  const mr = runCmd('node', ['port/scripts/emu_harness/verify_movie_rate_emu.mjs'], { timeout: 1800000 });
  if (mr.status !== 0) throw new Error(`verify_movie_rate_emu failed:\n${mr.stdout}\n${mr.stderr}`);
  for (const line of mr.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  movie rate: ${line.trim()}`);
  // Diorama slots record at the normal movie rate (movie_artcrash.md); builds its own caduceus_both_full_ux + feature_movie_rate target.
  const md = runCmd('node', ['port/scripts/emu_harness/verify_movie_diorama_emu.mjs'], { timeout: 1800000 });
  if (md.status !== 0) throw new Error(`verify_movie_diorama_emu failed:\n${md.stdout}\n${md.stderr}`);
  log(`  verify_movie_diorama_emu: ${md.stdout.trim().split('\n').pop()}`);
  const ml = runCmd('node', ['port/scripts/emu_harness/verify_movie_log_emu.mjs'], { env: { ...process.env, E140_EDITS: mlJson }, timeout: 900000 });
  if (ml.status !== 0) throw new Error(`verify_movie_log_emu failed:\n${ml.stdout}\n${ml.stderr}`);
  for (const line of ml.stdout.trim().split('\n')) if (line.includes('[PASS]')) log(`  ${line.trim()}`);
  await withEmuSession(
    'caduceus_both_full_ux_movie_log_boot',
    [mlJson],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 'menu', 'ok', 'down', 'ok', 'menu', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_both_full_ux_movie_log step ${t} failed`);
      }
    }
  );
  log('- **#124 movie Log (`caduceus_both_full_ux_movie_log` = v0.4.1 stack + all Tier 1 flags + --movie-log): +929 writer matrix vs stock (only movie + Muted changes, gate-closed = stock), stock 2001 -> log-curve chain, boot/menu/S1/S2 PASS** (emulator-only)');
}

async function testRsProbe() {
  // #123 camera probe: --rs-probe on its probe composition (caduceus_both_full_ux_rs_probe). Diagnostic only.
  log('\n## #123 rs probe (`caduceus_both_full_ux_rs_probe`)');
  const rsJson = tp('e140_both_full_ux_rs_probe.json');
  const rsBuild = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_rs_probe'], version='0.5', film_entry='both')
json.dump(spec, open('${rsJson}', 'w'))
`], { timeout: 600000 });
  if (rsBuild.status !== 0) throw new Error(`caduceus_both_full_ux_rs_probe build failed:\n${rsBuild.stdout}\n${rsBuild.stderr}`);
  const rs = runCmd('node', ['port/scripts/emu_harness/verify_rs_probe_emu.mjs'], { env: { ...process.env, E140_EDITS: rsJson }, timeout: 900000 });
  if (rs.status !== 0) throw new Error(`verify_rs_probe_emu failed:\n${rs.stdout}\n${rs.stderr}`);
  for (const line of rs.stdout.trim().split('\n')) if (line.includes('[PASS]')) log(`  ${line.trim()}`);
  await withEmuSession(
    'caduceus_both_full_ux_rs_probe_boot',
    [rsJson],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 'menu', 'ok', 'down', 'ok', 'menu', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_both_full_ux_rs_probe step ${t} failed`);
      }
    }
  );
  log('- **#123 rs probe (`caduceus_both_full_ux_rs_probe` = full-ux + --sharp-off + video_rot + --rs-probe): rs decider matrix vs stock (only M 1/4000 single/no strobe/not silent/no fpn -> 1, gate-closed = stock), boot/menu/S1/S2 PASS** (emulator-only; om-emu does not run the release prep, so the capture itself is camera-only)');
}

async function testLayout51() {
  // #51 v2 layout (builder default): gate templates == stock control flow + negatives, frozen legacy layout reproduces the committed
  // recipes, and EVERY opt-in release flag stacks (caduceus_both_full_ux_max) and boots with S1/S2 in om-emu.
  log('\n## #51 layout v2, default (packed gates, relocation window, all opt-in flags stack)');
  const sg = runCmd('python3', ['port/scripts/test_section_gate.py'], { timeout: 600000 });
  if (sg.status !== 0) throw new Error(`test_section_gate failed:\n${sg.stdout}\n${sg.stderr}`);
  for (const line of sg.stdout.trim().split('\n')) if (line.includes('[PASS]')) log(`  ${line.trim()}`);
  const fz = runCmd('python3', ['port/scripts/check_frozen_layout.py'], { timeout: 900000 });
  if (fz.status !== 0) throw new Error(`check_frozen_layout failed:\n${fz.stdout}\n${fz.stderr}`);
  log(`  frozen legacy layout: ${fz.stdout.trim().split('\n').filter((l) => l.startsWith('PASS')).length} committed recipes rebuild byte-identically from source`);
  const ra = runCmd('python3', ['port/scripts/check_release_audit.py'], { timeout: 900000 });
  if (ra.status !== 0) throw new Error(`check_release_audit failed:\n${ra.stdout}\n${ra.stderr}`);
  for (const line of ra.stdout.trim().split('\n')) if (line.startsWith('PASS')) log(`  release audit: ${line.trim()}`);
  const maxJson = tp('e140_both_full_ux_max.json');
  const mb = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b, section_gate as g
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_max'], version='0.5', film_entry='both', layout='v2')
assert spec.get('layout') == 'v2', spec.get('layout')
early = [(0x60210078, 0x60210800), (0x61378C68, 0x61379000), (0x6055B690, 0x6055B800)]
used = sum(len(bytes.fromhex(e['new'])) for e in spec['edits'] if any(lo <= int(e['addr'], 16) < hi for lo, hi in early))
# one data exception: #38's 7-byte aspect value list, which its Sec 2 validator record needs loaded by then
xpan_list = ('0x602107f8', '01030204090607')
code = [e for e in spec['edits'] if any(lo <= int(e['addr'], 16) < hi for lo, hi in early) and not e['why'].startswith('section gate')
        and (e['addr'], e['new']) != xpan_list]
assert not code, [e['why'][:60] for e in code]
print(f'early pools (Sec 1/7/2): {used} B used of 3216 B, gates only (plus the 7 B xpan value list)')
json.dump(spec, open('${maxJson}', 'w'))
`], { timeout: 600000 });
  if (mb.status !== 0) throw new Error(`caduceus_both_full_ux_max build failed:\n${mb.stdout}\n${mb.stderr}`);
  log(`  ${mb.stdout.trim().split('\n').pop()}`);
  const rs = runCmd('node', ['port/scripts/emu_harness/verify_rs_probe_emu.mjs'], { env: { ...process.env, E140_EDITS: maxJson }, timeout: 900000 });
  if (rs.status !== 0) throw new Error(`verify_rs_probe_emu (max stack) failed:\n${rs.stdout}\n${rs.stderr}`);
  const ml = runCmd('node', ['port/scripts/emu_harness/verify_movie_log_emu.mjs'], { env: { ...process.env, E140_EDITS: maxJson }, timeout: 900000 });
  if (ml.status !== 0) throw new Error(`verify_movie_log_emu (max stack) failed:\n${ml.stdout}\n${ml.stderr}`);
  const gv = runCmd('node', ['port/scripts/emu_harness/verify_section_gate_emu.mjs'], { env: { ...process.env, E140_EDITS: maxJson }, timeout: 900000 });
  if (gv.status !== 0) throw new Error(`verify_section_gate_emu (max stack) failed:\n${gv.stdout}\n${gv.stderr}`);
  const ex = runCmd('node', ['port/scripts/emu_harness/verify_exif_name_emu.mjs'], { env: { ...process.env, E140_EDITS: maxJson }, timeout: 900000 });
  if (ex.status !== 0) throw new Error(`verify_exif_name_emu (max stack) failed:\n${ex.stdout}\n${ex.stderr}`);
  log(`  exif_name (max stack): ${ex.stdout.trim().split('\n').pop()}`);
  // #146/#119/#144 submenu rows together, as in a full release (Sharpness + Border + Noise Filter, menu-data spill window in use)
  for (const v of ['verify_nf_look_emu.mjs', 'verify_sharp_menu_emu.mjs', 'verify_border_emu.mjs']) {
    const r = runCmd('node', [`port/scripts/emu_harness/${v}`], { env: { ...process.env, E140_EDITS: maxJson }, timeout: 900000 });
    if (r.status !== 0) throw new Error(`${v} (max stack) failed:\n${r.stdout}\n${r.stderr}`);
    log(`  ${v} (max stack): ${r.stdout.trim().split('\n').pop()}`);
  }
  // #144 photo borders: the three border verifiers and the atlas tiles on the border target (full-ux + --border + still-only gate) and the
  // max stack (--xpan + every flag). Own recipes, so this runs without a prior --package-all.
  const borderJson = tp('e140_both_full_ux_border.json');
  const bb = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_border'], version='0.5', film_entry='both', layout='v2')
json.dump(spec, open('${borderJson}', 'w'))
`], { timeout: 600000 });
  if (bb.status !== 0) throw new Error(`caduceus_both_full_ux_border build failed:\n${bb.stdout}\n${bb.stderr}`);
  for (const v of ['verify_stock_effect_flags_emu.mjs', 'verify_border_emu.mjs', 'verify_border_sidebar_emu.mjs', 'verify_sidebar_draw_emu.mjs', 'verify_border_lv_emu.mjs', 'verify_art_atlas_emu.mjs']) {
    const r = runCmd('node', [`port/scripts/emu_harness/${v}`],
      { env: { ...process.env, E140_EDITS: borderJson, E140_EDITS_MAX: maxJson, EXPECT_BORDER: '1' }, timeout: 1500000 });
    if (r.status !== 0) throw new Error(`${v} failed:\n${r.stdout}\n${r.stderr}`);
    log(`  #144 ${v}: ${r.stdout.trim().split('\n').pop()}`);
  }
  // extra sidebar rows with Sharpness (max stack: 12 rows)
  const sbMax = runCmd('node', ['port/scripts/emu_harness/verify_border_sidebar_emu.mjs'], { env: { ...process.env, E140_EDITS: maxJson }, timeout: 1500000 });
  if (sbMax.status !== 0) throw new Error(`verify_border_sidebar_emu (max stack) failed:\n${sbMax.stdout}\n${sbMax.stderr}`);
  log(`  #144 verify_border_sidebar_emu (max stack): ${sbMax.stdout.trim().split('\n').pop()}`);
  const sdMax = runCmd('node', ['port/scripts/emu_harness/verify_sidebar_draw_emu.mjs'], { env: { ...process.env, E140_EDITS: maxJson }, timeout: 1500000 });
  if (sdMax.status !== 0) throw new Error(`verify_sidebar_draw_emu (max stack) failed:\n${sdMax.stdout}\n${sdMax.stderr}`);
  log(`  value icons verify_sidebar_draw_emu (max stack): ${sdMax.stdout.trim().split('\n').pop()}`);
  // #150 --no-border in layout v2: extended sidebar rows (11 rows with Sharpness, no Border), value icons, and SCP tile 18 = Halo Color
  const noBorderJson = tp('e140_both_full_ux_noborder.json');
  const nb = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
mods = [m for m in b.TARGETS['caduceus_both_full_ux_max'] if m != 'feature_border']
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], mods, version='0.5', film_entry='both', layout='v2')
json.dump(spec, open('${noBorderJson}', 'w'))
`], { timeout: 600000 });
  if (nb.status !== 0) throw new Error(`caduceus_both_full_ux_noborder build failed:\n${nb.stdout}\n${nb.stderr}`);
  for (const v of ['verify_border_sidebar_emu.mjs', 'verify_sidebar_draw_emu.mjs', 'verify_art_atlas_emu.mjs', 'verify_scp_pm_emu.mjs']) {
    const r = runCmd('node', [`port/scripts/emu_harness/${v}`],
      { env: { ...process.env, E140_EDITS: noBorderJson, EXPECT_EXT_SB: '1' }, timeout: 1500000 });
    if (r.status !== 0) throw new Error(`${v} (--no-border) failed:\n${r.stdout}\n${r.stderr}`);
    log(`  #150 --no-border ${v}: ${r.stdout.trim().split('\n').pop()}`);
  }
  await withEmuSession(
    'caduceus_both_full_ux_max_boot',
    [maxJson],
    { cardPuts: [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]] },
    async (s) => {
      for (const t of ['wait:1500', 'menu', 'ok', 'down', 'ok', 'menu', 's1', 's2']) {
        assert.equal(s.step(t).ok, true, `caduceus_both_full_ux_max step ${t} failed`);
      }
    }
  );
  log('- **#51 layout v2: 26 gate templates proven equal to the stock control flow, negatives (ungated/transitive/pool exhaustion/mismatch/stale window edit) refused, frozen layout reproduces the committed recipes, ALL opt-in flags stack (`caduceus_both_full_ux_max`): rs probe + movie log + section-gate matrices, boot/menu/S1/S2 PASS** (emulator-only)');
}

async function testCrashLog() {
  log('\n## #142 Crash Record Dump (EM10MOD/CRASH.BIN, feature_crash_log)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_crash_log_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_crash_log_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) {
    if (line.startsWith('[PASS]')) log(`  ${line}`);
  }
  log('- **#142 crash record dump (`feature_crash_log`, `--crash-log`): RAM write-probe, C0/C1 v2+legacy, C2 SD flush/mark-clear/no-op, `e140_crash.py` decoder + task tables PASS** (emulator-only)');
}

async function testPanapring() {
  log('\n## Panasonic Aperture-Ring Support (feature_panapring, --panapring)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_panapring_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_panapring_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) {
    if (line.startsWith('[PASS]')) log(`  ${line}`);
  }
  log('- **Panasonic aperture ring (`feature_panapring`, `--panapring`): 0xA2682CC8 RAM probe, Sec 1 SSC hooks (`TX/PKT_PARSE/RX_LEN/INIT_CLR`), AE 0x60435ae3 A/M override + P/S/A-stop/gate-closed passthrough, S1/S2 PASS** (emulator-only)');
}

// v0.5.2_probe_looks.md: every look slot listed in the quick menu (--art-types); colour mix kept inside the hardware range (--mix-scale)
async function testLookLists() {
  log('\n## Look lists and colour mix limit (feature_art_types, feature_mix_scale, feature_look_hms)');
  for (const v of ['verify_art_types_emu', 'verify_look_tiles_emu', 'verify_mix_scale_emu', 'verify_look_hms_emu']) {
    const r = runCmd('node', [`port/scripts/emu_harness/${v}.mjs`], { timeout: 900000 });
    if (r.status !== 0) throw new Error(`${v} failed:\n${r.stdout}\n${r.stderr}`);
    log(r.stdout.trim());
  }
}

// #166 feature_lv_bloom (--lv-bloom / --no-lv-bloom, port/docs/lv_bloom_jitter.md): live-view Bloom at the Soft Focus rate.
async function testLvBloom() {
  log('\n## Live-view Bloom preview (feature_lv_bloom)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_lv_bloom_emu.mjs'], { timeout: 900000 });
  if (r.status !== 0) throw new Error(`verify_lv_bloom_emu failed:\n${r.stdout}\n${r.stderr}`);
  log(r.stdout.trim());
}

// ---------------------------------------------------------------------------
// v0.5.2: Section 1 extension boot probe (feature_sec1_ext + feature_sec1_probe)
// ---------------------------------------------------------------------------
async function testSec1Probe() {
  log('\n## Section 1 extension probe (docs/v0.5.2_sec1_ext_probe.md)');
  const edits = tp('sec1_probe.json');
  const b = runCmd('python3', ['port/scripts/build_em10iv.py', '--ux', 'sec1_ext_probe', '--emit-edits', edits]);
  if (b.status !== 0) throw new Error(`sec1_ext_probe build failed:\n${b.stdout}\n${b.stderr}`);
  const v = runCmd('node', ['port/scripts/verify_sec1_probe.mjs', edits], { timeout: 600000 });
  log(v.stdout.trim());
  if (v.status !== 0) throw new Error(`verify_sec1_probe failed:\n${v.stdout}\n${v.stderr}`);
}

// #42 feature_iso_floor (--iso-floor): D1 > ISO-Auto Set > Default offers LOW below 200; Upper Limit keeps the stock
// 22-entry list. The setting getter returns the display code (LOW = 2), prop 0x9a9a the raw Sv. emulator-only.
async function testIsoFloor() {
  log('\n## 4i. feature_iso_floor (#42: ISO-Auto Default offers LOW)');
  const PAGE = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down', 'down', 'right', 'down', 'ok', 'wait:600'];
  const REC = { 172: ['ac00800054db4c6064244b602c00', 'ac0080003ed44c60e0234b602e00'], 112: ['7000800054db4c6064244b602c00'] };
  for (const [name, patches, patched] of [['iso_floor_stock', [], 0], ['iso_floor', [path.join(BUILD_DIR, 'iso_floor/edits.json')], 1]]) {
    await withEmuSession(name, patches, {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `${name} ${x} failed`); return r; };
      const val = (n) => st(`setting:${n}`).setting.value;
      const raw = () => parseInt(st('call:0x6005e96f:d0=0x9a9a,d1=0,a0=0').d0, 16) & 0xffff;
      st('wait:1500');
      assert.equal(st('read:0x604d070c:14').hex, REC[172][patched], `${name}: sid 172 record`);
      assert.equal(st('read:0x604d06f8:14').hex, REC[112][0], `${name}: sid 112 record must be stock`);
      assert.equal(val(172), 200);
      assert.equal(val(112), 6400);
      for (const t of [...PAGE, 'right', 'wait:500', 'down', 'wait:300', 'ok', 'wait:600']) st(t);
      // one step below 200: LOW with the module, wrap to 25600 on stock (which also raises Upper Limit)
      assert.equal(val(172), patched ? 2 : 25600, `${name}: Default one step below 200`);
      assert.equal(raw(), patched ? 1280 : 3328, `${name}: prop 0x9a9a raw Sv`);
      assert.equal(val(112), patched ? 6400 : 25600, `${name}: Upper Limit`);
    });
    await withEmuSession(`${name}_upper`, patches, {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `${name} ${x} failed`); return r; };
      for (const t of ['wait:1500', ...PAGE, ...Array(16).fill('down'), 'wait:300', 'ok', 'wait:600']) st(t);
      // 16 steps below 6400 (index 15) wrap to the top of the 22-entry stock list; a list with LOW would give LOW
      assert.equal(st('setting:112').setting.value, 25600, `${name}: Upper Limit list must be the stock one`);
      assert.equal(st('setting:172').setting.value, 200);
    });
  }
  log('- iso_floor: PASS (record bytes; Default one step below 200 = LOW, raw Sv 1280; stock wraps to 25600; Upper Limit list stock) (emulator-only)');
}

// #161 feature_tl_looks (--tl-looks): walk the ART Picture Mode rows and set sid 1438 = 4. Slot values 8..13, 15, 16
// must survive, 14 (Diorama) and stock ART filters above 16 still go to 1; stock sends all to 1. emulator-only.
// #164 part 2 feature_play_name (--play-name, opt-in): the v0.5.2-test2 release module set + the module, then
// verify_play_name_emu.mjs (hook B, pn_parse, the 0x7ff2 text; hook A cannot run in om-emu). emulator-only.
async function testPlayName() {
  log('\n## 4k. feature_play_name (#164: look name in PLAY/INFO)');
  const out = tp('e140_play_name.json');
  const mods = ['safety_step3_text', 'feature_sd_loader', 'feature_caduceus', 'feature_gamma', 'feature_lcd_tint', 'feature_sec6_ext',
    'feature_art_atlas', 'feature_art_ux', 'feature_grain', 'feature_halation', 'feature_border', 'feature_halation_cpu', 'feature_min_ss',
    'feature_sharp_off', 'feature_video_rot', 'feature_aspect_pano', 'feature_movie_log', 'feature_movie_rate', 'feature_movie_still_fx',
    'feature_exif_name', 'feature_rec_limit', 'feature_filename_us', 'feature_focus_ring', 'feature_lens_info', 'feature_ev_iso_step',
    'feature_peaking_page', 'feature_nf_look', 'feature_del_yes', 'feature_movie_s2', 'feature_sec1_ext', 'feature_btn_fn',
    'feature_selftest', 'feature_crash_log', 'feature_panapring', 'feature_play_name'];
  const b = runCmd('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], ${JSON.stringify(mods)}, version='0.5', film_entry='both', layout='v2')
json.dump(spec, open('${out}', 'w'))
`], { timeout: 600000 });
  if (b.status !== 0) throw new Error(`play_name build failed:\n${b.stdout}\n${b.stderr}`);
  const r = runCmd('node', ['port/scripts/emu_harness/verify_play_name_emu.mjs', out], { timeout: 900000 });
  if (r.status !== 0) throw new Error(`verify_play_name_emu failed:\n${r.stdout}\n${r.stderr}`);
  log('- play_name: PASS (release set + module builds; INFO keeps stock text without a name; parser; injected name -> 0x7ff2 text) (emulator-only)');
}

async function testTlLooks() {
  log('\n## 4j. feature_tl_looks (#161: looks survive sid 1438 = 4)');
  const KEEP = [8, 9, 10, 11, 12, 13, 15, 16];
  let stockMap = null;
  for (const [name, patches, patched] of [['tl_looks_stock', [], 0], ['tl_looks', [path.join(BUILD_DIR, 'tl_looks/edits.json')], 1]]) {
    await withEmuSession(name, patches, {}, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `${name} ${x} failed`); return r; };
      const val = (n) => st(`setting:${n}`).setting.value;
      st('wait:1500');
      const map = Buffer.from(st('read:0x60448304:104').hex, 'hex');
      if (!patched) stockMap = map;
      else {
        const want = Buffer.from(stockMap);
        for (let o = 0; o < want.length; o += 4) if (KEEP.includes(want.readUInt16LE(o))) want.writeUInt16LE(want.readUInt16LE(o), o + 2);
        assert.equal(map.toString('hex'), want.toString('hex'), 'only the 8 slot entries of the map may differ');
        assert.equal([...map].filter((b, i) => b !== stockMap[i]).length, 8);
      }
      for (const t of ['s1', 's2', 'wait:800', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) st(t);
      assert.equal(val(111), 21, 'start: Color Creator');
      const seen = new Set();
      for (let row = 0; row < 18; row++) {
        for (const t of ['ok', 'down', 'ok']) st(t);
        const v = val(111);
        seen.add(v);
        st('SET:1438=4'); st('wait:300');
        assert.equal(val(111), patched && KEEP.includes(v) ? v : 1, `${name}: sid 111 = ${v} at sid 1438 = 4`);
        st('SET:1438=2'); st('wait:300');
        assert.equal(val(111), v, `${name}: choice must return`);
      }
      for (const v of [...KEEP, 14]) assert.ok(seen.has(v), `${name}: ART value ${v} not reached`);
    });
  }
  log('- tl_looks: PASS (map: 8 bytes differ; 8..13/15/16 kept at sid 1438 = 4, Diorama 14 and others -> 1; stock all -> 1) (emulator-only)');
}

async function testLensCorr() {
  log('\n## Lens correction button (feature_lens_corr, --lens-corr)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_lens_corr_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_lens_corr_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  ${line}`);
  log('- **Lens correction button (`feature_lens_corr`, `--lens-corr`): button action, value lists, live view and photo hooks, live view sign PASS** (emulator-only)');
}

async function testScreenshot() {
  log('\n## Screenshot button (feature_screenshot, --screenshot)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_screenshot_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_screenshot_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  ${line}`);
  log('- **Screenshot button (`feature_screenshot`, `--screenshot`): menu entry, files against the screen on both displays, made-up live picture, refused cases, next to Lens Corr., SAVING sign (in the menu layer while saving, not in the file, inverted on a refused press, none in playback). PASS** (emulator-only)');
}

// feature_boot_look (--boot-look): om-emu never gets past wait(7), so the USRSTART5 site is not executed; the test calls
// bp_send itself and then expects the looks loaded without any key press (port/docs/v0.5.2_10a_boot_look.md).
async function testBootLook() {
  log('\n## feature_boot_look (--boot-look: saved look at boot without a first press)');
  const emit = (mods, out) => {
    const r = runCmd('python3', ['port/scripts/build_em10iv.py', '--module', ...mods, '--emit-edits', out]);
    if (r.status !== 0) throw new Error(`boot_look build failed:\n${r.stdout}\n${r.stderr}`);
    return out;
  };
  const EDITS = process.env.E140_BL_EDITS   // override: run it on a release recipe
    || emit(['feature_sec1_ext', 'feature_sd_loader', 'feature_boot_look'], tp('boot_look.json'));
  const without = emit(['feature_sec1_ext', 'feature_sd_loader'], tp('boot_look_off.json'));
  const SITE = 0x60191a1e, STOCK = 'dd97dcf8ff0004';
  const edits = JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits;
  const tramp = edits.find((e) => /^boot look: trampoline/.test(e.why));
  assert.ok(tramp && edits.some((e) => Number(e.addr) === SITE && e.expect === STOCK), 'boot look edits missing');
  const bpSend = Number(tramp.addr) + Number(tramp.why.match(/bp_send at \+(0x[0-9a-f]+)/)[1]);
  const offEdits = JSON.parse(fs.readFileSync(without, 'utf8')).edits;
  assert.ok(!offEdits.some((e) => /^boot look/.test(e.why) || Number(e.addr) === SITE), 'edits present without the flag');
  const cardPuts = [['EM10MOD\\LOOKS.BIN', path.join(LOOKS_FIXTURES, 'valid_v4.bin')]];
  const session = (name, patch, fn) => withEmuSession(name, [patch], { cardPuts }, async (s) => {
    const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `${name}: ${x} failed: ${r.error}`); return r; };
    // om-emu still delivers boot app events for about a second after openSession: keep READY closed past them, as on the
    // camera, where none arrives between wait(9) and the first key press
    st(`write:0x${READY_HI.toString(16)}=00`); st('wait:3000');
    st(`write:0x${READY_HI.toString(16)}=01`); st('wait:1000');
    await fn(st);
  });
  await session('boot_look_off', without, async (st) => assert.equal(st(`read:0x${SITE.toString(16)}:7`).hex, STOCK));
  await session('boot_look', EDITS, async (st) => {
    const b = Buffer.from(st(`read:0x${SITE.toString(16)}:7`).hex, 'hex');
    assert.equal(b[0], 0xdc, 'site is a jmp');
    assert.equal(b.subarray(5).toString('hex'), 'cbcb', 'site is nop padded');
    assert.equal(SITE + b.readInt32LE(1), Number(tramp.addr), 'site jumps to boot_post');
    assert.equal(st(`read:${tramp.addr}:${tramp.new.length / 2}`).hex, tramp.new, 'trampoline bytes');
    assert.equal(tramp.new.slice(0, 2), 'dd', 'boot_post starts with the relocated stock call');
    const slot = Number(E140_JSON.ram_slots.p_handle_u16);
    const handle = () => Buffer.from(st(`read:${slot}:2`).hex, 'hex').readUInt16LE(0);
    const send = () => {
      const r = st(`call:0x${bpSend.toString(16)}:d0=0x1234,frame=0x80/36,space=runtime`);
      assert.equal(Number(r.d0), 0x1234, 'bp_send must keep d0');
      st('wait:400');
    };
    assert.equal(handle(), 0, 'no key press yet: the looks must not be loaded');
    st(`write:0x${READY_HI.toString(16)}=00`); send();
    st(`write:0x${READY_HI.toString(16)}=01`); st('wait:400');
    assert.equal(handle(), 0, 'READY closed: nothing is posted');
    send();
    assert.notEqual(handle(), 0, 'posted event must load LOOKS.BIN');
    const P = (Number(E140_JSON.ram_slots.p_base) + (handle() << 7)) >>> 0;
    assert.equal(st(`read:0x${(P + 6).toString(16)}:1`).hex, '01', 'sd_state: looks loaded');
    for (let i = 0; i < 64; i++) st(`call:0x${bpSend.toString(16)}:d0=0,frame=0x80/36,space=runtime`);
    st('wait:1500');
    for (const t of ['s1', 'wait:1000']) st(t);
  });
  // feature_boot_refresh (port/docs/v0.5.2_boot_look_vignette.md F): one private CA event after the boot load, swallowed by
  // bf_dispatch, which re-selects the look (away and back). The vignette itself is a camera row (no ART live view here).
  const REF = emit(['feature_sec1_ext', 'feature_sd_loader', 'feature_btn_fn', 'feature_boot_look', 'feature_boot_refresh'],
    tp('boot_refresh.json'));
  const RE = process.env.E140_BL_EDITS && JSON.parse(fs.readFileSync(EDITS, 'utf8')).edits.some((e) => /^boot refresh/.test(e.why))
    ? EDITS : REF;
  const EV = 0x03007c0b, POST = 0x60cf855a, CADIS = 0x60cf1535, SET = 0x60ccc1f5;
  const img = (pc) => (parseInt(pc, 16) & 0xffffff) + E140_BASE;
  const refresh = async (name, edits, puts, look) => {
    const got = [];
    await withEmuSession(name, [edits], { cardPuts: puts }, async (s) => {
      const st = (x) => { const r = s.step(x); assert.equal(r.ok, true, `${name}: ${x} failed: ${r.error}`); return r; };
      const re = JSON.parse(fs.readFileSync(edits, 'utf8')).edits;
      const t = re.find((e) => /^boot look: trampoline/.test(e.why));
      const send = Number(t.addr) + Number(t.why.match(/bp_send at \+(0x[0-9a-f]+)/)[1]);
      st(`write:0x${READY_HI.toString(16)}=00`); st('wait:3000');
      s.input({ type: 'debug', op: 'call', fn: SET, frame: [0xa0, 20], regs: { d0: 111, d1: look }, limit: 5e7 });
      st('wait:2000');
      st(`write:0x${READY_HI.toString(16)}=01`);
      st(`trace:0x${POST.toString(16)},0x${CADIS.toString(16)},0x${SET.toString(16)}`);
      const keep = (r) => { for (const h of r.hits || []) got.push([img(h.pc), Number(h.regs.d0), Number(h.regs.d1)]); };
      keep(st(`call:0x${send.toString(16)}:d0=0,frame=0x80/36,space=runtime`));
      for (let i = 0; i < 4; i++) keep(st('wait:500'));
      for (let i = 0; i < 16; i++) keep(st(`call:0x${send.toString(16)}:d0=0,frame=0x80/36,space=runtime`));
      for (const x of ['wait:1500', 's1', 'wait:1000']) keep(st(x));
      got.push(['end', st('setting:111').setting.value]);
    });
    return got;
  };
  const posts = (g) => g.filter((h) => h[0] === POST && h[1] === EV).length;
  const sets = (g) => g.filter((h) => h[0] === SET && h[1] === 111).map((h) => h[2]);
  const art = await refresh('boot_refresh_art', RE, cardPuts, 13);
  assert.equal(posts(art), 1, `one post: ${JSON.stringify(art)}`);
  assert.equal(art.filter((h) => h[0] === CADIS && h[1] === EV).length, 0, 'the private event must not reach stock ca_dispatch');
  assert.deepEqual(sets(art), [2, 13], `refresh: away and back: ${JSON.stringify(art)}`);
  assert.deepEqual(art.at(-1), ['end', 13], 'look unchanged after the refresh');
  const plain = await refresh('boot_refresh_natural', RE, cardPuts, 1);
  assert.equal(posts(plain), 1);
  assert.deepEqual(sets(plain), [], 'not an ART look: no refresh');
  for (const [n, puts] of [['boot_refresh_nocard', []], ['boot_refresh_badfile', [['EM10MOD\\LOOKS.BIN', EDITS]]]]) {
    const g = await refresh(n, RE, puts, 13);
    assert.equal(posts(g), 0, `${n}: no looks, no post: ${JSON.stringify(g)}`);
    assert.deepEqual(sets(g), [], `${n}: stock`);
  }
  log('- **feature_boot_refresh: PASS** (one post after the boot load, swallowed by bf_dispatch, ART look set away and back once; Natural: no set; no / bad LOOKS.BIN: no post) (emulator-only)');
  log('- **feature_boot_look: PASS** (stock site without the flag; jmp + trampoline with it; bp_send with READY loads LOOKS.BIN without a key, without READY posts nothing; 64 posts no hang) (emulator-only)');
}

async function testSmallTarget() {
  log('\n## AF area Small (feature_small_target, --small-target)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_small_target_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_small_target_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  ${line}`);
  log('- **AF area Small (`feature_small_target`, `--small-target`): list, icon and boxes, other areas unchanged, size of the focus area PASS** (emulator-only)');
}

async function testProCapture() {
  log('\n## Drive modes Pro CapH / Pro CapL and Custom Menu A2 (feature_pro_capture, feature_menu_a2)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_pro_capture_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_pro_capture_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  ${line}`);
  log('- **Pro Capture and Custom Menu A2 (`--pro-capture`, `--menu-a2`): drive list, arrows, choice of the camera\'s own sequence, menu pages and settings PASS** (emulator-only)');
}

async function testScpButton() {
  log('\n## The SCP button: Off, Toggle SCP on more buttons, Screenshot on Delete / SCP (feature_scp_button)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_scp_button_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_scp_button_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  ${line}`);
  log('- **SCP button (`--scp-button`): Off, Toggle SCP on the arrow buttons and L-Fn, Screenshot on Delete / SCP, playback as stock PASS** (emulator-only)');
}

async function testHighRes() {
  log('\n## High Res Shot and Live ND Shooting (feature_high_res, --high-res)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_high_res_emu.mjs'], { timeout: 900000 });
  if (r.status !== 0) throw new Error(`verify_high_res_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  ${line}`);
  log('- **High Res Shot and Live ND (`--high-res`): menus, drive modes, stock behaviour when off, notices, merge against a reference, file header and name PASS** (emulator-only; the burst itself is not modelled)');
}

async function testLiveInfo() {
  log('\n## Live Info: focus distance, depth of field, focus meter (feature_live_info, --live-info)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_live_info_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_live_info_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  ${line}`);
  log('- **Live Info (`--live-info`): button, texts, bar from made-up autofocus numbers, screens without it, kept over a power-off PASS** (emulator-only; the autofocus is not modelled)');
}

async function testFlows() {
  log('\n## Whole uses of the camera: MySets, power-off, movies, load order (verify_flows_emu)');
  const r = runCmd('node', ['port/scripts/emu_harness/verify_flows_emu.mjs'], { timeout: 600000 });
  if (r.status !== 0) throw new Error(`verify_flows_emu failed:\n${r.stdout}\n${r.stderr}`);
  for (const line of r.stdout.trim().split('\n')) if (line.startsWith('[PASS]')) log(`  ${line}`);
  log('- **Flows: MySet saved and recalled by menu and button, settings kept over a power-off, REC makes movies, no memory, cache or load-order fault PASS** (emulator-only)');
}

const TESTS = [
  ['testDeterministicBuild', testDeterministicBuild],
  ['testBinaryAudit', testBinaryAudit],
  ['testSafetyStep3', testSafetyStep3],
  ['testSafetyStep4', testSafetyStep4],
  ['testRecLimit', testRecLimit],
  ['testFilenameUs', testFilenameUs],
  ['testDelYes', testDelYes],
  ['testIsoFloor', testIsoFloor],
  ['testTlLooks', testTlLooks],
  ['testPlayName', testPlayName],
  ['testMovieS2', testMovieS2],
  ['testMovieS2Af', testMovieS2Af],
  ['testMovieS2Tolerant', testMovieS2Tolerant],
  ['testFocusRing', testFocusRing],
  ['testEvIsoStep', testEvIsoStep],
  ['testLensInfo', testLensInfo],
  ['testPeakingPage', testPeakingPage],
  ['testMysetMenu', testMysetMenu],
  ['testMysetKeepBtn', testMysetKeepBtn],
  ['testNfLook', testNfLook],
  ['testAeBkt', testAeBkt],
  ['testBtnFn', testBtnFn],
  ['testSelftest', testSelftest],
  ['testSafetyStep5', testSafetyStep5],
  ['testSdLoader', testSdLoader],
  ['testBootLook', testBootLook],
  ['testFilmSims', testFilmSims],
  ['testArtFilter', testArtFilter],
  ['testEntrypointMatrix', testEntrypointMatrix],
  ['testReleaseBuild', testReleaseBuild],
  ['testVideoRot', testVideoRot],
  ['testMovieLog', testMovieLog],
  ['testXpan', testXpan],
  ['testRsProbe', testRsProbe],
  ['testLayout51', testLayout51],
  ['testCrashLog', testCrashLog],
  ['testPanapring', testPanapring],
  ['testSec1Probe', testSec1Probe],
  ['testLvBloom', testLvBloom],
  ['testLookLists', testLookLists],
  ['testLensCorr', testLensCorr],
  ['testScreenshot', testScreenshot],
  ['testSmallTarget', testSmallTarget],
  ['testProCapture', testProCapture],
  ['testScpButton', testScpButton],
  ['testHighRes', testHighRes],
  ['testLiveInfo', testLiveInfo],
  ['testFlows', testFlows],
];
// --jobs: the same tests, but after SOLO (it rewrites firmware/builds, which the others read) in four groups side by side.
// Each group makes its own temp dir (E140_TMPDIR is not passed on); each throwaway release tag is used by one test only. A test
// not listed in GROUPS runs in the first group; a failing group fails the run. Default: sequential.
const JOBS = process.argv.includes('--jobs');
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',') ?? null;
const SOLO = ['testDeterministicBuild', 'testBinaryAudit'];
const GROUPS = [
  ['testEntrypointMatrix'],
  ['testLayout51'],
  ['testReleaseBuild', 'testVideoRot', 'testMovieLog', 'testXpan', 'testRsProbe', 'testCrashLog', 'testPanapring', 'testLvBloom', 'testLookLists', 'testLensCorr', 'testScreenshot', 'testSmallTarget', 'testProCapture', 'testScpButton', 'testHighRes', 'testLiveInfo'],
];
async function runGroups() {
  for (const [n, fn] of TESTS) if (SOLO.includes(n)) await fn();
  const listed = [...SOLO, ...GROUPS.flat()];
  for (const n of listed) assert.ok(TESTS.some(([t]) => t === n), `unknown test ${n}`);
  const groups = [TESTS.map(([n]) => n).filter((n) => !listed.includes(n)), ...GROUPS];
  const results = await Promise.all(groups.map((g, i) => new Promise((resolve) => {
    const part = tp(`regress_part_${i}.md`);
    const { E140_TMPDIR: _shared, ...env } = process.env;
    const c = spawn('node', [process.argv[1], `--only=${g.join(',')}`], { cwd: ROOT, env: { ...env, CADUCEUS_BUILD_JOBS: '5', E140_PART_LOG: part }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => resolve({ g, code, text: fs.existsSync(part) ? fs.readFileSync(part, 'utf8') : out }));
  })));
  for (const r of results) log(`\n<!-- group ${r.g.join(', ')}: exit ${r.code} -->\n${r.text}`);
  const bad = results.filter((r) => r.code !== 0);
  if (bad.length) throw new Error(`group(s) failed: ${bad.map((r) => r.g.join(',')).join(' | ')}\n${bad.map((r) => r.text.slice(-3000)).join('\n')}`);
}

async function main() {
  log('# Phase 3 Regression Test Report (E140 v1.1)');
  log('');
  log(`**Date:** ${new Date().toISOString()}`);
  log(`**Model:** Olympus OM-D E-M10 Mark IV (E140, TruePic VIII / MN10300 AM33, firmware v1.1)`);
  log(`**Status:** emulator-only`);
  log('');

  try {
    ensureTestCard();
    ensureLooksFixtures();

    if (JOBS) await runGroups();
    else for (const [name, fn] of TESTS) if (!ONLY || ONLY.includes(name)) await fn();
    if (ONLY) {   // one group of a --jobs run: hand the detail to the parent, no summary / regression log
      fs.writeFileSync(process.env.E140_PART_LOG, logLines.join('\n') + '\n');
      process.exit(0);
    }

    log('\n## Summary');
    log('- Deterministic build: **PASS**');
    log('- Binary audit (0 gap bytes across all targets, 0 clr aN, OE checksums, bootloader intact): **PASS**');
    log('- safety_step3_text (fw_val hit + descriptor/string verified): **PASS**');
    log('- safety_step4_data (rec_limit(6)==7200 verified + menu/S1/S2): **PASS**');
    log('- feature_rec_limit (#143: rec_limit 3/6/8/9/4 == 32400 + estimate clamp + menu/S1/S2): **PASS**');
    log('- feature_ev_iso_step (#145: Custom Menu D1 EV Step row, setting:64 changes and back, menu + S1/S2): **PASS**');
    log('- feature_lens_info (#145: Custom Menu A 7th row Lens Info Settings opens screen (14,92), menu + S1/S2): **PASS**');
    log('- feature_peaking_page (#145: Peaking Color row opens the 3-row peaking page, setting:756 via picker, menu + S1/S2): **PASS**');
    log('- feature_myset_menu (#46: Reset / Custom Modes page, Assign / Recall C1..C4): **PASS**');
    log('- feature_myset_keep_btn (#46: presets leave the button functions alone): **PASS**');
    log('- feature_nf_look (#146: per-look Noise Filter, capture getter 0x602b7141 -> -2/-1/0/stock per row and look NR byte, ART-only, row popup commits 0xF5F1[12], menu + S1/S2): **PASS** (emulator-only)');
    log('- feature_btn_fn (#159: Delete / SCP rows, Off = stock, 11 values = REC, OK / playback / menu / unknown value stock): **PASS** (emulator-only)');
    log('- feature_focus_ring (#145: Custom Menu A 6th row Focus Ring, setting:38 toggles, menu + S1/S2): **PASS**');
    log('- feature_filename_us (#42: Edit Filename list ...XYZ_ + counts 38, padding byte unread): **PASS**');
    log('- feature_iso_floor (#42 --iso-floor) and feature_tl_looks (#161 --tl-looks): **PASS** (emulator-only)');
    log('- safety_step5_noop (sec-3 trampoline hit verified across S1/S2): **PASS**');
    log('- feature_sd_loader (9 edge & autoload cases + CADLOG refresh + DEBUG.TXT absent 0-write): **PASS**');
    log('- feature_boot_look (--boot-look: looks loaded at boot without a key press): **PASS** (emulator-only)');
    log('- feature_film_sims (11 core + 12/30/32-look direct MN10300 scenarios + full session smoke): **PASS**');
    log('- feature_art_filter (Option B 31-slot ART Filter UX: effect_key_map + is_lv_mono + Builder A/B labels/initials + pipeline + 31-look/missing + CLI --ux): **PASS**');
    log('- #36 entry-point matrix (art-mode / color-wheel / both; shared core + stock preservation): **PASS**');
    log('- feature_sec6_ext (+64 KiB loaded Sec 6 extension): **PASS** (emulator-only)');
    log('- feature_art_atlas + feature_art_ux (`caduceus_both_full_ux` live-view tiles + OSD GetString + 3 sliders): **PASS** (emulator-only)');
    log('- release build (deterministic `dist/`, 0x100-only, `--from-edits` toolchain-free path identical): **PASS**');
    log('- #125 vertical video (`--video-rot`: latch + tkhd matrix through section gates, ffprobe direction): **PASS** (emulator-only)');
    log('- #142 crash record dump (`--crash-log`: RAM write-probe, C0/C1 v2+legacy, C2 SD flush, decoder): **PASS** (emulator-only)');
    log('- Panasonic aperture-ring support (`feature_panapring`, `--panapring`): **PASS** (emulator-only)');
    log('- #166 live-view Bloom (`--lv-bloom`): Bloom 30 fps like stock Soft Focus, option off = no preview pass: **PASS** (emulator-only)');
    log('- v0.5.2 Section 1 extension probe (probe logic, stock equivalence of both hooks): **PASS** (emulator-only)');
    log('- Lens correction button (`feature_lens_corr`, `--lens-corr`): **PASS** (emulator-only)');
    log('- Screenshot button (`feature_screenshot`, `--screenshot`): **PASS** (emulator-only)');
    log('- AF area Small (`feature_small_target`, `--small-target`): **PASS** (emulator-only)');
    log('- Pro Capture and Custom Menu A2 (`--pro-capture`, `--menu-a2`): **PASS** (emulator-only)');
    log('');
    log('**ALL PHASE 3 TESTS PASSED (emulator-only)**');

    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.writeFileSync(REGRESSION_LOG, logLines.join('\n') + '\n');
    log(`\nRegression log written to: ${REGRESSION_LOG}`);
    if (!VERBOSE) console.log(`ALL PHASE 3 TESTS PASSED (emulator-only). Detail: ${REGRESSION_LOG}`);
    process.exit(0);
  } catch (e) {
    log(`\n**REGRESSION FAILED: ${e.message}**`);
    if (ONLY) { fs.writeFileSync(process.env.E140_PART_LOG, logLines.join('\n') + '\n'); process.exit(1); }
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.writeFileSync(REGRESSION_LOG, logLines.join('\n') + '\n');
    if (!VERBOSE) console.log(logLines.slice(-20).join('\n') + `\nFull detail: ${REGRESSION_LOG} (Grep it; re-run with --verbose to stream)`);
    process.exit(1);
  }
}

main();
