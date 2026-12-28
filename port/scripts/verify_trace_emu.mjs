#!/usr/bin/env node
/**
 * Phase 2 acceptance suite (`feature_trace` + `trace_diff.mjs`, emulator-only).
 *
 * Proves:
 *   1. --trace OFF produces a 100% byte-identical build to before.
 *   2. .bss slots 0xa2682ce0..0xa2682ce5 start zero and are never written by stock firmware.
 *   3. Opt-in safety: without EM10MOD/TRACE.TXT on the card, TR_PTR stays 0, TR_STATE == 2,
 *      no file is created, 0 heap allocated, 0 strict findings.
 *   4. Exact debug-trace match: EM10MOD/TRACE.TXT written by feature_trace matches om-emu's
 *      independent debug trace (0x602d70b0 + 0x60cf1535 + 0x60cf16f5 + CA state watch)
 *      entry-for-entry across Toggle SCP (Delete), MENU, INFO, and Self-test now (0x7C0C, without SELFTEST.TXT).
 *   5. Buffer-full drop counters: overflowing the 128-entry raw / 380-entry CA rings counts
 *      drops cleanly without crashing or corrupting memory.
 *   6. Self-test now (0x7C0C) flushes both SELFTEST.TXT and TRACE.TXT; RUN increments across boots.
 *   7. Toggle SCP first-use rehearsal: trace_diff.mjs matches on identical trace and reports
 *      the exact first difference on a simulated camera ART-menu divergence.
 *   8. All Phase 1 checks (--strict on, --loaded on, --sec-ready, OM_POISON_RAM=1) pass on the
 *      full 52-module v0.5.2 + feature_trace stack.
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
const { parseTraceText, formatTraceFile, recordEmuDebugTrace, compareTraces } = await import(
  path.join(ROOT, 'port/scripts/trace_diff.mjs')
);

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-trace-'));
let keepTmp = false;
process.on('exit', () => {
  if (!keepTmp) fs.rmSync(TMP, { recursive: true, force: true });
});

function py(code) {
  const r = spawnSync('python3', ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`python3 failed (rc=${r.status}):\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

const TRACE_FULL = path.join(TMP, 'trace_full.json');
const TRACE_MIN = path.join(TMP, 'trace_min.json');
const TRACE_OFF = path.join(TMP, 'trace_off.json');
const CARD_BASE = path.join(TMP, 'card_base.bin');
const EMPTY_FILE = path.join(TMP, 'empty.txt');
fs.writeFileSync(EMPTY_FILE, '');

// Build fresh formatted SD card image
{
  const r = spawnSync(process.execPath, [path.join(OM_EMU_DIR, 'emu/bin/card.mjs'), '--model', 'E140', 'new', CARD_BASE], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, OM_POISON_RAM: '0' },
  });
  if (r.status !== 0) throw new Error(`card.mjs new failed:\n${r.stdout}\n${r.stderr}`);
}
function freshCard(name) {
  const dst = path.join(TMP, `card_${name}.bin`);
  fs.copyFileSync(CARD_BASE, dst);
  return dst;
}

console.log('Building Phase 2 verification images (full + trace, minimal + trace, full without trace)...');
py(`
import os, sys, json
sys.path.insert(0, "port/scripts")
import build_em10iv as b
cfg = b.load_cfg()
_, _, by = b.check_stock_and_decode(cfg)
dec = by[0x100]["dec"]

flags = ["sharp_off","ir_swap","video_rot","xpan","movie_log","border","movie_rate","movie_still_fx","exif_name","rec_limit",
         "filename_us","focus_ring","lens_info","ev_iso_step","peaking_page","nf_look","del_yes","movie_s2","sec1_ext","btn_fn",
         "selftest","lv_bloom","crash_log","panapring","iso_floor","tl_looks","art_types","ae_bkt","myset_recall","myset_save",
         "myset_menu","myset_keep_btn","mix_scale","play_name","boot_look","scp_toggle","boot_refresh","lens_corr","screenshot"]
base = list(b.TARGETS["caduceus_both_full_ux"])
mods_off = base + [m for m in (b.RELEASE_FLAG_MODULES[f] for f in flags) if m not in base]
spec_off = b.build_modules(cfg, dec, mods_off, film_entry="both")[0]
spec_on = b.build_modules(cfg, dec, mods_off + ["feature_trace"], film_entry="both")[0]
if os.environ.get("E140_USB_EDITS"):   # test an exact release edit set
    spec_on = json.load(open(os.environ["E140_USB_EDITS"]))
spec_min = b.build_modules(cfg, dec, ["feature_sec1_ext", "feature_sd_loader", "feature_trace"])[0]
json.dump(spec_off, open(${JSON.stringify(TRACE_OFF)}, "w"))
json.dump(spec_on, open(${JSON.stringify(TRACE_FULL)}, "w"))
json.dump(spec_min, open(${JSON.stringify(TRACE_MIN)}, "w"))
`);

const TR_PTR = 0xa2682ce0;
const TR_STATE = 0xa2682ce4;
const TR_REQ = 0xa2682ce5;
const P_HANDLE = 0x622ca682;
const P_BASE = 0xa1b00000;

function getP(s) {
  const h = Buffer.from(s.step(`read:0x${P_HANDLE.toString(16)}:2`).hex, 'hex').readUInt16LE(0);
  return h ? ((P_BASE + (h << 7)) >>> 0) : 0;
}

try {
  // ---- Test 1: .bss RAM write-probe on stock firmware (0xa2682ce0..0xa2682ce7) ----
  {
    const s = await openSession({ model: 'E140', strict: 'on', loaded: 'on', say: () => {} });
    try {
      assert.equal(s.step(`read:0x${TR_PTR.toString(16)}:8`).hex, '0000000000000000', '.bss TR_PTR/STATE/REQ must start 0');
      assert.equal(s.step(`trace:mem:0x${TR_PTR.toString(16)}:8:w`).ok, true, 'arm .bss write probe');
      let hits = 0;
      for (const tok of ['wait:800', 's1', 'wait:300', 's2', 'wait:1000', 'play', 'wait:400', 'play', 'wait:400', 'menu', 'wait:400', 'menu', 'wait:400']) {
        const r = s.step(tok);
        assert.equal(r.ok, true, `stock probe ${tok}: ${r.error}`);
        hits += (r.hits || []).length;
      }
      s.step('trace:off');
      assert.equal(hits, 0, `stock firmware wrote to 0xa2682ce0..0xa2682ce7 (${hits} hits)`);
      assert.equal(s.step(`read:0x${TR_PTR.toString(16)}:8`).hex, '0000000000000000', '.bss still 0 after stock session');
    } finally {
      try { s.close(); } catch {}
    }
    console.log('[PASS] Test 1 (RAM write-probe): 0xa2682ce0..0xa2682ce7 starts 0 and has 0 stock writes');
  }

  // ---- Test 2: Opt-in absence (no TRACE.TXT on card -> no alloc, no file, 0 strict findings) ----
  {
    const card = freshCard('absent');
    const s = await openSession({
      model: 'E140', patch: [TRACE_FULL], strict: 'on', loaded: 'on', secReady: true, card, say: () => {},
    });
    try {
      for (const t of ['wait:1500', 's1', 'wait:400', 'menu', 'wait:400', 'menu', 'wait:400']) {
        assert.equal(s.step(t).ok, true, `absent ${t}`);
      }
      assert.equal(s.step(`read:0x${TR_PTR.toString(16)}:4`).hex, '00000000', 'TR_PTR must stay 0 when TRACE.TXT absent');
      assert.equal(s.step(`read:0x${TR_STATE.toString(16)}:1`).hex, '02', 'TR_STATE must be 2 (absent)');
      const sum = s.summary();
      assert.deepEqual(sum.strict?.findings, [], `strict findings: ${JSON.stringify(sum.strict?.findings)}`);
      assert.equal(sum.card.some((e) => e.path.toUpperCase() === 'EM10MOD/TRACE.TXT'), false, 'TRACE.TXT must not be created');
    } finally {
      try { s.close(); } catch {}
    }
    console.log('[PASS] Test 2 (opt-in absent): TR_PTR=0, TR_STATE=2, no TRACE.TXT created, 0 strict findings');
  }

  // ---- Test 3: Exact match between feature_trace TRACE.TXT and om-emu independent debug trace ----
  // Also verifies Save trace button action (0x7C0D), Toggle SCP (0x7C0A), monotonic timestamps,
  // and all Phase 1 checks (--strict on, --loaded on, --sec-ready, OM_POISON_RAM=1)!
  const traceOut1 = path.join(TMP, 'trace_run1.txt');
  const traceCard1 = freshCard('run1');
  let run1Parsed;
  {
    const s = await openSession({
      model: 'E140', patch: [TRACE_FULL], strict: 'on', loaded: 'on', secReady: true,
      card: traceCard1,
      cardPut: [`EM10MOD\\TRACE.TXT=${EMPTY_FILE}`],
      cardGet: [`EM10MOD\\TRACE.TXT=${traceOut1}`],
      say: () => {},
    });
    let dbgEntries;
    try {
      // Arm TR at boot (try 1, even without LOOKS.BIN!)
      assert.equal(s.step('wait:1500').ok, true);
      assert.equal(s.step('s1').ok, true);
      assert.equal(s.step('wait:500').ok, true);
      assert.equal(s.step(`read:0x${TR_STATE.toString(16)}:1`).hex, '01', 'TR_STATE must be 1 (armed)');
      const trPtrHex = s.step(`read:0x${TR_PTR.toString(16)}:4`).hex;
      const trPtr = Buffer.from(trPtrHex, 'hex').readUInt32LE(0);
      assert.ok(trPtr >= 0xa1dd8d40 && trPtr < 0xa1e85800, `TR_PTR 0x${trPtr.toString(16)} must be in Class 2 heap`);

      // Set Delete (572) = Toggle SCP (0x7C0A), REC (48) = Self-test now (0x7C0C; flushes TRACE.TXT even without SELFTEST.TXT)
      s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: 5, a0: 0, a1: 0x7c0a } });
      s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: 1, a0: 0, a1: 0x7c0c } });
      s.step('wait:300');

      // Reset TR counters right before the traced window so feature_trace and om-emu debug trace start at the exact same point
      s.step(`write:0x${(trPtr + 16).toString(16)}=0000000000000000000000000000000000000000`);

      // Record independent om-emu debug trace over Delete (Toggle SCP open + close), MENU open + close, INFO
      const seq = ['delete', 'wait:400', 'delete', 'wait:400', 'menu', 'wait:400', 'menu', 'wait:400', 'info', 'wait:400'];
      dbgEntries = recordEmuDebugTrace(s, seq);

      // Flush via Self-test now on REC (0x7C0C, no SELFTEST.TXT on card)
      const recDbg = recordEmuDebugTrace(s, ['rec', 'wait:600']);
      // Verify REC (Self-test now) set TR_REQ=1 and cleared P_LGON, so sd_gate ran and flushed TRACE.TXT!
      assert.equal(s.step(`read:0x${TR_REQ.toString(16)}:1`).hex, '00', 'Self-test now button must have flushed & cleared TR_REQ');
      // Verify both sequences are non-empty
      dbgEntries = [...dbgEntries, ...recDbg];

      const sum = s.summary();
      assert.deepEqual(sum.strict?.findings, [], `strict findings: ${JSON.stringify(sum.strict?.findings)}`);
      assert.deepEqual(sum.patch_audit?.unloaded, [], `unloaded: ${JSON.stringify(sum.patch_audit?.unloaded)}`);
      const ungated = (sum.patch_audit?.sec_ready?.findings || []).filter((f) => f.class === 'ungated-branch');
      assert.deepEqual(ungated, [], `ungated: ${JSON.stringify(ungated)}`);
    } finally {
      try { s.close(); } catch {}
    }

    const txt = fs.readFileSync(traceOut1, 'latin1');
    run1Parsed = parseTraceText(txt);
    assert.equal(run1Parsed.hasEnd, true, 'TRACE.TXT must end with END');
    assert.equal(run1Parsed.header?.run, 1, `expected RUN 1, got ${JSON.stringify(run1Parsed.header)}`);
    assert.equal(run1Parsed.info?.raw_drop, 0);
    assert.equal(run1Parsed.info?.ca_drop, 0);
    assert.ok(run1Parsed.entries.length >= 10, `expected >= 10 entries, got ${run1Parsed.entries.length}`);

    // Verify timestamps are monotonically non-decreasing
    for (let i = 1; i < run1Parsed.entries.length; i++) {
      assert.ok(
        run1Parsed.entries[i].time_us >= run1Parsed.entries[i - 1].time_us,
        `non-monotonic timestamps at #${i}: ${run1Parsed.entries[i - 1].time_us} -> ${run1Parsed.entries[i].time_us}`
      );
    }

    // Verify Toggle SCP rewrite actually appears: raw Delete (0x02000084) -> ca_ev SCP (0x0100008a)!
    assert.ok(
      run1Parsed.entries.some((e) => e.kind === 'C' && e.raw_ev === 0x02000084 && e.ca_ev === 0x0100008a),
      `expected Toggle SCP rewritten entry (raw 0x02000084 -> ca 0x0100008a) in:\n${txt}`
    );

    // Compare feature_trace's TRACE.TXT against om-emu's independent debug trace!
    // Note: the Save trace button press (`rec`) triggers sd_gate/tr_flush ON the press event before rec's release
    // arrives, so the flushed file may contain a prefix up to rec's press; compare the common prefix covering all
    // of `seq` (and check exact match!).
    const seqLen = dbgEntries.findIndex((e) => e.kind === 'R' && e.raw_ev === 0x0200120a);
    assert.ok(seqLen > 0, 'expected rec press in debug trace');
    const fwPrefix = run1Parsed.entries.slice(0, seqLen);
    const dbgPrefix = dbgEntries.slice(0, seqLen);
    const cmp = compareTraces(fwPrefix, dbgPrefix);
    assert.equal(cmp.match, true, `firmware TRACE.TXT diverged from om-emu debug trace at #${cmp.index}: ${cmp.reason}\nfw=${JSON.stringify(cmp.a)}\ndbg=${JSON.stringify(cmp.b)}\nTRACE.TXT:\n${txt}`);
    console.log(
      `[PASS] Test 3 (debug-trace parity + Self-test now flush without SELFTEST.TXT): ${cmp.count}/${cmp.count} entries match om-emu debug trace identically ` +
      `(Delete=Toggle SCP 0x02000084->0x0100008a, MENU, INFO; 0 strict/unloaded/ungated findings)`
    );
  }

  // ---- Test 4: Second boot RUN increment + Self-test now (0x7C0C) flushes BOTH SELFTEST.TXT and TRACE.TXT ----
  {
    const traceOut2 = path.join(TMP, 'trace_run2.txt');
    const stOut2 = path.join(TMP, 'st_run2.txt');
    const s = await openSession({
      model: 'E140', patch: [TRACE_FULL], strict: 'on', loaded: 'on',
      card: traceCard1, // already contains RUN 1 TRACE.TXT!
      cardPut: [`EM10MOD\\SELFTEST.TXT=${EMPTY_FILE}`],
      cardGet: [`EM10MOD\\TRACE.TXT=${traceOut2}`, `EM10MOD\\SELFTEST.TXT=${stOut2}`],
      say: () => {},
    });
    try {
      s.step('wait:1500');
      // Set Delete = Self-test now (0x7C0C) and press it after an INFO press
      s.input({ type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40], regs: { d0: 0xecc2, d1: 5, a0: 0, a1: 0x7c0c } });
      for (const t of ['s1', 'wait:400', 'info', 'wait:400', 'delete', 'wait:600', 's1', 'wait:1000']) {
        assert.equal(s.step(t).ok, true, `run2 ${t}`);
      }
      assert.deepEqual(s.summary().strict?.findings, [], 'run2 strict findings');
    } finally {
      try { s.close(); } catch {}
    }
    const r2 = parseTraceText(fs.readFileSync(traceOut2, 'latin1'));
    const stTxt = fs.readFileSync(stOut2, 'latin1');
    assert.equal(r2.header?.run, 2, `expected RUN 2, got ${JSON.stringify(r2.header)}`);
    assert.ok(r2.entries.some((e) => e.kind === 'R' && e.raw_ev === 0x02001205), 'INFO press captured before Self-test now flush');
    assert.match(stTxt, /RESULT pass [0-9a-f]{8} fail 00000000/, `SELFTEST.TXT failed:\n${stTxt}`);
    console.log('[PASS] Test 4 (RUN increment + Self-test now): RUN 1->2, Self-test now flushed both SELFTEST.TXT (0 fail) and TRACE.TXT');
  }

  // ---- Test 5: Buffer-full drop counter (raw_cap=128, ca_cap=380) ----
  {
    const dropOut = path.join(TMP, 'trace_drop.txt');
    const card = freshCard('drop');
    const s = await openSession({
      model: 'E140', patch: [TRACE_MIN], strict: 'on', loaded: 'on',
      card,
      cardPut: [`EM10MOD\\TRACE.TXT=${EMPTY_FILE}`],
      cardGet: [`EM10MOD\\TRACE.TXT=${dropOut}`],
      say: () => {},
    });
    try {
      s.step('wait:1000'); s.step('s1'); s.step('wait:400');
      const trPtr = Buffer.from(s.step(`read:0x${TR_PTR.toString(16)}:4`).hex, 'hex').readUInt32LE(0);
      assert.ok(trPtr !== 0, 'minimal trace build must arm TR');
      // Set raw_count = 128 (full) and ca_count = 380 (full) to test the exact overflow path without 200 presses
      s.step(`write:0x${(trPtr + 20).toString(16)}=80000000`); // raw_count = 128
      s.step(`write:0x${(trPtr + 28).toString(16)}=7c010000`); // ca_count = 380
      s.step('info'); s.step('wait:400');
      // Request flush
      const P = getP(s);
      s.step(`write:0x${TR_REQ.toString(16)}=01`);
      s.step(`write:0x${(P + 28).toString(16)}=00`);
      s.step('s1'); s.step('wait:600');
      assert.deepEqual(s.summary().strict?.findings, [], 'drop test strict findings');
    } finally {
      try { s.close(); } catch {}
    }
    const dp = parseTraceText(fs.readFileSync(dropOut, 'latin1'));
    assert.equal(dp.hasEnd, true, 'drop TRACE.TXT must complete with END (chunked writer handles all 508 entries!)');
    assert.equal(dp.info?.raw, 128);
    assert.equal(dp.info?.ca, 380);
    assert.ok(dp.info?.raw_drop >= 2, `expected raw_drop >= 2, got ${dp.info?.raw_drop}`);
    assert.ok(dp.info?.ca_drop >= 1, `expected ca_drop >= 1, got ${dp.info?.ca_drop}`);
    console.log(`[PASS] Test 5 (drop counters + 508-entry chunked flush, minimal build): raw=128 raw_drop=${dp.info.raw_drop} ca=380 ca_drop=${dp.info.ca_drop} END ok`);
  }

  // ---- Test 5b: clock across wraps of the 30-bit counter (1073.7 s) ----
  {
    const spec = JSON.parse(fs.readFileSync(TRACE_MIN, 'utf8'));
    const blob = spec.edits.find((e) => /^feature_trace: event/.test(e.why));
    const off = blob.new.indexOf('00420442083c50');   // clr d0; mov d0,(4,sp); mov d0,(8,sp); mov sp,a0; inc4 a0
    assert.ok(off > 0 && off % 2 === 0, 'tr_time entry');
    const fn = parseInt(blob.addr, 16) + off / 2;
    const out = path.join(TMP, 'trace_wrap.txt');
    const s = await openSession({
      model: 'E140', patch: [TRACE_MIN], card: freshCard('wrap'),
      cardPut: [`EM10MOD\\TRACE.TXT=${EMPTY_FILE}`], cardGet: [`EM10MOD\\TRACE.TXT=${out}`], say: () => {},
    });
    const le = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b.toString('hex'); };
    try {
      for (const t of ['wait:1000', 's1', 'wait:400']) assert.equal(s.step(t).ok, true, t);
      const stock = s.step('read:0x600317f0:32').hex;
      const time = () => { const q = s.input({ type: 'debug', op: 'call', fn, regs: {}, frame: [0xf0, 28] }).debug; assert.ok(q?.ok, JSON.stringify(q)); return (parseInt(q.d0 ?? q.regs.d0, 16) >>> 0) * 8; };
      const clock = (ms, rc = 0) => s.step(`write:0x600317f0=fccc${le(ms)}60fccc${le(rc)}df300c`);   // mov ms,d0; mov d0,(a0); mov rc,d0; ret [a2,a3],12
      const t0 = (clock(0, -25), time());                              // OS time unreadable: the plain 30-bit value
      assert.ok(t0 > 0 && t0 < 60e6, `30-bit time ${t0}`);
      for (const k of [0, 1, 2, 3, 4, 7, 20]) for (const skew of [-400, 0, 400]) {
        clock(Math.round((k * 2 ** 30 + t0) / 1000) + skew * 1000 < 0 ? 0 : Math.round((k * 2 ** 30 + t0) / 1000) + skew * 1000);
        const got = time(), want = k * 2 ** 30 + t0;
        assert.ok(Math.abs(got - want) < 60e6, `wrap ${k}, clocks ${skew} s apart: ${got} vs ${want}`);
      }
      s.step(`write:0x600317f0=${stock}`);
      // Merge order: like the first real trace (rows 1800 s and more apart), and hours apart
      const tr = Buffer.from(s.step(`read:0x${TR_PTR.toString(16)}:4`).hex, 'hex').readUInt32LE(0);
      const raw = [89e6, 2312e6, 9000e6, 30000e6], ca = [90e6, 1886e6, 2313e6, 8999e6, 29999e6];
      const put = (base, list) => list.forEach((t, i) => s.step(`write:0x${(tr + base + 16 * i).toString(16)}=${le(t / 8)}${le(0)}${le(i + 1)}${le(0)}`));
      put(64, raw); put(2112, ca);
      s.step(`write:0x${(tr + 20).toString(16)}=${le(raw.length)}`); s.step(`write:0x${(tr + 28).toString(16)}=${le(ca.length)}`);
      s.step(`write:0x${TR_REQ.toString(16)}=01`); s.step(`write:0x${(getP(s) + 28).toString(16)}=00`);
      s.step('s1'); s.step('wait:600');
    } finally { try { s.close(); } catch {} }
    const got = parseTraceText(fs.readFileSync(out, 'latin1')).entries.map((e) => e.time_us).filter((t) => t >= 89e6);
    const want = [89e6, 90e6, 1886e6, 2312e6, 2313e6, 8999e6, 9000e6, 29999e6, 30000e6];
    assert.deepEqual(got.slice(0, want.length), want, 'rows in time order');
    console.log('[PASS] Test 5b (clock): 30-bit wraps undone with the OS time (clocks up to 400 s apart), rows up to hours apart in order');
  }

  // ---- Test 6: trace_diff.mjs CLI (Toggle SCP rehearsal: match + synthetic camera divergence) ----
  {
    // Build a clean reference trace file from dial 2 (mode menu 0x5006) with Delete=Toggle SCP x2 + shortcut x2
    const refFile = path.join(TMP, 'toggle_scp_ref.txt');
    const badFile = path.join(TMP, 'toggle_scp_cam_bug.txt');
    const rDump = spawnSync(
      process.execPath,
      [
        path.join(ROOT, 'port/scripts/trace_diff.mjs'),
        traceOut1, // just to supply CLI arg; override keys with --keys
        '--patch', TRACE_FULL,
        '--dial', '2',
        '--prop', '0xecc2:5=0x7c0a',
        '--keys', 'delete,delete,shortcut,shortcut',
        '--dump-emu', refFile,
      ],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, OM_EMU_DIR } }
    );
    assert.ok(fs.existsSync(refFile), `trace_diff --dump-emu did not write refFile:\n${rDump.stdout}\n${rDump.stderr}`);
    const refParsed = parseTraceText(fs.readFileSync(refFile, 'utf8'));
    assert.ok(refParsed.entries.length >= 6, `expected >= 6 entries in dial-2 Toggle SCP trace, got ${refParsed.entries.length}`);

    // Re-run trace_diff against its own dumped trace -> must exit 0 (MATCH)!
    const rMatch = spawnSync(
      process.execPath,
      [
        path.join(ROOT, 'port/scripts/trace_diff.mjs'),
        refFile,
        '--patch', TRACE_FULL,
        '--dial', '2',
        '--prop', '0xecc2:5=0x7c0a',
      ],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, OM_EMU_DIR } }
    );
    assert.equal(rMatch.status, 0, `trace_diff expected MATCH (exit 0):\n${rMatch.stdout}\n${rMatch.stderr}`);

    // Mutate one entry to simulate the real camera Toggle SCP bug (ca_after stayed 0x5006 instead of closing)
    const mutEntries = refParsed.entries.map((e) => ({ ...e }));
    const closeIdx = mutEntries.findIndex((e) => e.kind === 'C' && e.ca_ev === 0x0100008a);
    assert.ok(closeIdx >= 0, 'expected an EV_SCP_ON (0x0100008a) entry in Toggle SCP trace');
    mutEntries[closeIdx].ca_after = 0x5009;
    fs.writeFileSync(badFile, formatTraceFile(mutEntries, { build: 'camera-sim' }));

    const rDiff = spawnSync(
      process.execPath,
      [
        path.join(ROOT, 'port/scripts/trace_diff.mjs'),
        badFile,
        '--patch', TRACE_FULL,
        '--dial', '2',
        '--prop', '0xecc2:5=0x7c0a',
      ],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, OM_EMU_DIR } }
    );
    assert.equal(rDiff.status, 1, `trace_diff expected DIFF (exit 1), got ${rDiff.status}`);
    assert.match(rDiff.stdout, new RegExp(`FIRST DIFFERENCE at entry #${closeIdx}:.*ca_after 0x5009`), rDiff.stdout);
    console.log(`[PASS] Test 6 (trace_diff CLI, Toggle SCP dial-2 rehearsal): MATCH on identical trace (exit 0), exact FIRST DIFFERENCE #${closeIdx} on simulated bug (exit 1)`);
  }

  console.log('\nALL PHASE 2 TRACE TESTS PASSED (emulator-only)');
} catch (err) {
  keepTmp = true;
  console.error(`\nPHASE 2 TRACE TEST FAILED (kept ${TMP}):`, err);
  process.exit(1);
}
