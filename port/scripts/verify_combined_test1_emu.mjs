#!/usr/bin/env node
/**
 * Combined om-emu verifier for --usb-charge-log + --trace in ONE build
 * (exact v0.5.2-test16 recipe + both opt-in modules, tag v0.0.0-autotest1).
 *
 * Proves (all emulator-only):
 *   1. Both modules coexist in the same build with disjoint .bss slots
 *      (TR_PTR=0xa2682ce0..e5, USBCHG_STP=0xa2682ce8..eb), passing all static audits.
 *   2. With EM10MOD/TRACE.TXT seeded on the SD card, both modules arm and run
 *      concurrently in the same om-emu session (OM_POISON_RAM=1, strict=on, loaded=on).
 *   3. Each module writes its own file (EM10MOD/USBCHG.TXT and EM10MOD/TRACE.TXT)
 *      while the other is active, without corrupting each other's .bss or heap state.
 *   4. Both files read back intact from the SD card (valid # usbchg v2 rows + valid
 *      # trace v1 ... END with both raw R and CA C entries).
 *
 *   node port/scripts/verify_combined_test1_emu.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);

const OM_EMU_DIR = execFileSync('python3', [path.join(ROOT, 'port/scripts/prepare_om_emu.py')], {
  cwd: ROOT,
  encoding: 'utf8',
}).trim();
process.env.OM_EMU_DIR = OM_EMU_DIR;
process.env.OM_POISON_RAM = '1';

const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const { parseTraceText } = await import(path.join(ROOT, 'port/scripts/trace_diff.mjs'));

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-combined1-'));
process.on('exit', () => {
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch {}
});

const EDITS_PATH = path.join(TMP, 'combined_test1_edits.json');
const CARD_PATH = path.join(TMP, 'card_combined.bin');
const EMPTY_TRACE = path.join(TMP, 'empty_trace.txt');
fs.writeFileSync(EMPTY_TRACE, '');

const TR_PTR = 0xa2682ce0;
const TR_STATE = 0xa2682ce4;
const TR_REQ = 0xa2682ce5;
const USBCHG_STP = 0xa2682ce8;
const PERM_ADDR = 0xa2715d00;
const ST_MAGIC = 0x55434847; // 'UCHG'
const h = (x) => `0x${(x >>> 0).toString(16)}`;

// 1. Build exact v0.5.2-test16 recipe + --usb-charge-log + --trace
{
  const py = `
import json, sys
sys.path.insert(0, "port/scripts")
import build_em10iv as B

cfg = B.load_cfg()
_, _, by_kind = B.check_stock_and_decode(cfg)
dec = by_kind[0x100]["dec"]
ref = json.load(open("port/releases/v0.5.2-test16/edits.json"))
base_mods = B.release_modules("art_filter", "full-ux")[0]
extra_mods = [m for m in ref["modules"] if m not in base_mods] + ["feature_usb_charge_log", "feature_trace"]
spec, _, _ = B.build_release_spec(cfg, by_kind, "v0.0.0-autotest1", "art_filter", "0.5.2", "full-ux", extra_mods, "v2")
sec6 = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16)
sec1 = B.sec1_ext_end_for(cfg, spec["modules"])
B.audit_edits_against_tails(cfg, dec, spec["edits"], B.cfg_allow_sites(cfg, spec["modules"]), sec6_ext_end=sec6, sec1_ext_end=sec1)
assert "feature_usb_charge_log" in spec["modules"] and "feature_trace" in spec["modules"]
json.dump(spec, open(${JSON.stringify(EDITS_PATH)}, "w"))
print(f"BUILT combined v0.0.0-autotest1: {len(spec['modules'])} modules, {len(spec['edits'])} edits")
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `combined build failed:\n${r.stdout}\n${r.stderr}`);
  process.stdout.write(r.stdout);
}

// 2. Create fresh SD card image
{
  const r = spawnSync(process.execPath, [path.join(OM_EMU_DIR, 'emu/bin/card.mjs'), '--model', 'E140', 'new', CARD_PATH], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, OM_POISON_RAM: '0' },
  });
  assert.equal(r.status, 0, `card.mjs new failed:\n${r.stdout}\n${r.stderr}`);
}

// 3. Boot ONE session with both modules active and exercise both concurrently
const s = await openSession({
  model: 'E140',
  patch: [EDITS_PATH],
  card: CARD_PATH,
  cardPut: [`EM10MOD\\TRACE.TXT=${EMPTY_TRACE}`],
  strict: 'on',
  loaded: 'on',
  secReady: true,
  say: () => {},
});

const ok = (tok) => {
  const r = s.step(tok);
  assert.equal(r.ok, true, `step ${tok} failed: ${r.error}`);
  return r;
};
const readBuf = (a, n) => Buffer.from(ok(`read:${h(a)}:${n}`).hex, 'hex');
const u32 = (a) => readBuf(a, 4).readUInt32LE(0);
const u8 = (a) => readBuf(a, 1)[0];

try {
  // Boot settle + first BCHK_MAIN tick and first sd_gate probe (via s1)
  ok('wait:2000');
  // Assign Delete (572 / idx 5) = Toggle SCP (0x7c0a) and REC (48 / idx 1) = Self-test now (0x7c0c)
  s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: 5, a0: 0, a1: 0x7c0a } });
  s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: 1, a0: 0, a1: 0x7c0c } });
  ok('s1');
  ok('wait:1500');

  const trPtr = u32(TR_PTR);
  const trState = u8(TR_STATE);
  const ucPtr = u32(USBCHG_STP);
  assert.ok(trPtr > 0, `TR_PTR must be non-zero after sd_gate, got ${h(trPtr)}`);
  assert.equal(trState, 1, `TR_STATE must be 1 (armed), got ${trState}`);
  assert.ok(ucPtr > 0, `USBCHG_STP must be non-zero after BCHK_MAIN ticks, got ${h(ucPtr)}`);
  assert.notEqual(trPtr, ucPtr, 'TR_PTR and USBCHG_STP must point to distinct heap blocks');
  assert.equal(u32(ucPtr), ST_MAGIC, `UCHG magic mismatch at ${h(ucPtr)}`);

  // First USBCHG.TXT write while feature_trace is armed & active (wait >= 10s for sample + write)
  for (let i = 0; i < 6; i++) ok('wait:2000');
  const wr1 = u32(ucPtr + 36);
  assert.ok(wr1 >= 1, `expected USBCHG.TXT wr_ok >= 1 while trace active, got ${wr1}`);

  // Exercise traced events (Delete = Toggle SCP, MENU, INFO) while usb_charge_log is active
  for (const tok of ['delete', 'wait:400', 'delete', 'wait:400', 'menu', 'wait:400', 'menu', 'wait:400', 'info', 'wait:400']) {
    ok(tok);
  }

  // Trigger on-demand TRACE.TXT flush via REC (Self-test now 0x7C0C)
  ok('rec');
  ok('wait:800');
  assert.equal(u8(TR_REQ), 0, 'TR_REQ must clear after flush');

  // Verify usb_charge_log continues sampling & appending AFTER TRACE.TXT flush
  for (let i = 0; i < 6; i++) ok('wait:2000');
  const wr2 = u32(ucPtr + 36);
  assert.ok(wr2 > wr1, `expected USBCHG.TXT wr_ok to increase after TRACE.TXT flush (${wr1} -> ${wr2})`);
  assert.equal(u32(TR_PTR), trPtr, 'TR_PTR unchanged');
  assert.equal(u8(TR_STATE), 1, 'TR_STATE still 1');
  assert.equal(u32(USBCHG_STP), ucPtr, 'USBCHG_STP unchanged');
  assert.equal(u32(ucPtr), ST_MAGIC, 'UCHG magic intact');
  assert.equal(u8(PERM_ADDR), 0, 'charge permission byte 0xa2715d00 untouched');

  // Read back BOTH files from the SD card
  const usbDst = path.join(TMP, 'USBCHG.TXT');
  const trDst = path.join(TMP, 'TRACE.TXT');
  ok(`card-get:EM10MOD\\USBCHG.TXT=${usbDst}`);
  ok(`card-get:EM10MOD\\TRACE.TXT=${trDst}`);

  const usbTxt = fs.readFileSync(usbDst, 'utf8');
  const usbLines = usbTxt.trim().split(/\r?\n/);
  assert.ok(usbLines[0].startsWith('# usbchg v2 '), `bad USBCHG.TXT header: ${usbLines[0]}`);
  assert.ok(usbLines.length >= 3, `expected header + >=2 USBCHG rows, got ${usbLines.length}`);

  const trTxt = fs.readFileSync(trDst, 'latin1');
  const parsed = parseTraceText(trTxt);
  assert.equal(parsed.hasEnd, true, 'TRACE.TXT missing END marker');
  assert.equal(parsed.header?.build, 'v0.0.0-autotest1', `bad TRACE.TXT header: ${JSON.stringify(parsed.header)}`);
  assert.equal(parsed.header?.run, 1, `expected RUN 1, got ${JSON.stringify(parsed.header)}`);
  const rawEntries = parsed.entries.filter((e) => e.kind === 'R');
  const caEntries = parsed.entries.filter((e) => e.kind === 'C');
  assert.ok(rawEntries.length >= 4, `expected >= 4 raw trace entries, got ${rawEntries.length}`);
  assert.ok(caEntries.length >= 1, `expected >= 1 CA trace entries, got ${caEntries.length}`);
  assert.ok(
    rawEntries.some((e) => e.raw_ev === 0x02000084) && caEntries.some((e) => e.ca_ev === 0x0100008a),
    'expected Delete raw (0x02000084) and Toggle SCP CA (0x0100008a) entries in TRACE.TXT'
  );

  const sum = s.summary();
  assert.deepEqual(sum.strict?.findings, [], `strict findings: ${JSON.stringify(sum.strict?.findings)}`);
  assert.deepEqual(sum.patch_audit?.unloaded, [], `unloaded: ${JSON.stringify(sum.patch_audit?.unloaded)}`);
  const ungated = (sum.patch_audit?.sec_ready?.findings || []).filter((f) => f.class === 'ungated-branch');
  assert.deepEqual(ungated, [], `ungated: ${JSON.stringify(ungated)}`);

  const closed = s.close();
  assert.equal(closed.ok, true, `session close errors: ${JSON.stringify(closed.errors)}`);

  console.log(
    `[PASS] Combined emu (--usb-charge-log + --trace): TR_PTR=${h(trPtr)} USBCHG_STP=${h(ucPtr)} ` +
    `USBCHG.TXT=${usbLines.length - 1} rows (wr_ok=${wr2}) TRACE.TXT=${rawEntries.length} raw + ${caEntries.length} ca (END ok), 0 strict/loaded/ungated findings (emulator-only)`
  );
  console.log('ALL COMBINED TEST1 EMU CHECKS PASSED (emulator-only)');
} catch (err) {
  try { s.close(); } catch {}
  throw err;
}
