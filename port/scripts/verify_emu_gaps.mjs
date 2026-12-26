#!/usr/bin/env node
/**
 * Phase 1 acceptance suite: proves each new emulator gap check FAILS on a small copy
 * of the real historical fault and PASSES on the current build (emulator-only).
 *
 * Checks covered:
 *   1. --strict on (STRICT_ALLOW.E140): catches cave-store (v0.5.2-test1 Sec 1 ext crash)
 *      and image-store; passes with 0 findings on the current full v0.5.2 stack.
 *   2. --loaded on (S-STALERAM): catches code/data placed in an unloaded inter-section gap
 *      (patch_audit.unloaded + UnloadedCode fetch fault + 0xA5 poison / unloaded-read);
 *      passes with 0 unloaded ranges on the current full v0.5.2 stack.
 *   3. --sec-ready (sequential 1..9): catches an ungated Sec 2 -> Sec 6 branch both
 *      statically (ungated-branch) and dynamically with READY bit 5 clear (unready-run);
 *      passes with 0 ungated branches on the current full v0.5.2 stack.
 *   4. OM_POISON_RAM=1 (non-.bss RAM junk at init): catches a fault reading uninitialized
 *      0xa2aea600 (v0.5.2-test11-exp Screenshot S1 bug); current feature_screenshot passes.
 *   5. settings_diff (all 1,198 MySet sids): catches MySet recall clobbering button sids
 *      without feature_myset_keep_btn (v0.5.2-test14); current build with keep_btn passes.
 *
 * Usage:
 *   node port/scripts/verify_emu_gaps.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);

// Ensure patched om-emu copy exists under tmp/om-emu-e140 and point OM_EMU_DIR at it.
const OM_EMU_DIR = execFileSync('python3', [path.join(ROOT, 'port/scripts/prepare_om_emu.py')], {
  cwd: ROOT,
  encoding: 'utf8',
}).trim();
process.env.OM_EMU_DIR = OM_EMU_DIR;

const SESSION_BIN = path.join(OM_EMU_DIR, 'emu/bin/session.mjs');
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const { readMysetSids, snapshotSettings, diffSettings } = await import(
  path.join(ROOT, 'port/scripts/emu_harness/settings_diff.mjs')
);

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-emu-gaps-'));
let keepTmp = false;
process.on('exit', () => {
  if (!keepTmp) fs.rmSync(TMP, { recursive: true, force: true });
});

function py(code) {
  const r = spawnSync('python3', ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`python3 failed (rc=${r.status}):\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

function runSessionCli(args, extraEnv = {}) {
  const r = spawnSync(process.execPath, [SESSION_BIN, '--model', 'E140', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, OM_EMU_DIR, ...extraEnv },
    timeout: 120000,
    maxBuffer: 16 * 1024 * 1024,
  });
  let summary = null;
  for (const line of (r.stdout || '').split('\n')) {
    const t = line.trim();
    if (t.startsWith('{')) {
      try {
        const obj = JSON.parse(t);
        if (obj.summary) summary = obj;
      } catch {}
    }
  }
  return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '', summary };
}

// Build fixtures once using the project's real assembler and builder.
const FULL_EDITS = path.join(TMP, 'full_v052.json');
const FAULT_CAVE_STORE = path.join(TMP, 'fault_cave_store.json');
const FAULT_UNLOADED_CODE = path.join(TMP, 'fault_unloaded_code.json');
const FAULT_UNLOADED_READ = path.join(TMP, 'fault_unloaded_read.json');
const FAULT_UNGATED_SEC = path.join(TMP, 'fault_ungated_sec.json');
const FAULT_UNINIT_RAM = path.join(TMP, 'fault_uninit_ram.json');
const MYSET_NO_KEEP = path.join(TMP, 'myset_no_keep.json');
const MYSET_WITH_KEEP = path.join(TMP, 'myset_with_keep.json');

console.log('Building Phase 1 verification fixtures (current full stack + 5 small fault copies)...');
py(`
import sys, json
sys.path.insert(0, "port/scripts")
import build_em10iv as b

cfg = b.load_cfg()
_, _, by = b.check_stock_and_decode(cfg)
dec = by[0x100]["dec"]
BASE = 0x60020020

def asm(src, addr, syms=None):
    blob, _ = b.assemble_asm(".am33_2\\n.text\\n.global _start\\n_start:\\n" + src, addr, syms or {}, audit=False)
    return blob

def stock_hex(addr, n):
    o = addr - BASE
    return dec[o:o+n].hex()

# 0. Current full v0.5.2 stack (51 modules)
flags = ["sharp_off","ir_swap","video_rot","xpan","movie_log","border","movie_rate","movie_still_fx","exif_name","rec_limit",
         "filename_us","focus_ring","lens_info","ev_iso_step","peaking_page","nf_look","del_yes","movie_s2","sec1_ext","btn_fn",
         "selftest","lv_bloom","crash_log","panapring","iso_floor","tl_looks","art_types","ae_bkt","myset_recall","myset_save",
         "myset_menu","myset_keep_btn","mix_scale","play_name","boot_look","scp_toggle","boot_refresh","lens_corr","screenshot"]
base = list(b.TARGETS["caduceus_both_full_ux"])
mods = base + [m for m in (b.RELEASE_FLAG_MODULES[f] for f in flags) if m not in base]
full_spec = b.build_modules(cfg, dec, mods, film_entry="both")[0]
json.dump(full_spec, open(${JSON.stringify(FULL_EDITS)}, "w"))

# 1. Fault: store into Section 1 extension (v0.5.2-test1 bf_latch crash form)
sec1_spec = b.build_modules(cfg, dec, ["feature_sec1_ext"])[0]
cave_blob = asm("mov 0x60211120,a0\\nmov d0,(a0)\\nret [],4\\n", 0x60211000)
sec1_spec["edits"].append({
    "kind": "0x100", "addr": "0x60211000",
    "expect": stock_hex(0x60211000, len(cave_blob)), "new": cave_blob.hex(),
    "why": "fault: cave-store into Sec 1 ext 0x60211120"
})
json.dump(sec1_spec, open(${JSON.stringify(FAULT_CAVE_STORE)}, "w"))

# 2a. Fault: code placed in unloaded inter-section gap past Sec 3 end (0x605b2100)
gap_code = asm("mov 0x1234,d0\\nret [],4\\n", 0x605b2100)
json.dump({"camera": "E140", "components": ["0x100"], "edits": [{
    "kind": "0x100", "addr": "0x605b2100",
    "expect": stock_hex(0x605b2100, len(gap_code)), "new": gap_code.hex(),
    "why": "fault: code in unloaded Sec 3..4 gap"
}]}, open(${JSON.stringify(FAULT_UNLOADED_CODE)}, "w"))

# 2b. Fault: code in valid Sec 1 tail reading a word from unloaded Sec 3..4 gap (0x605b2200)
gap_reader = asm("mov (0x605b2200),d0\\nret [],4\\n", 0x60210700)
json.dump({"camera": "E140", "components": ["0x100"], "edits": [{
    "kind": "0x100", "addr": "0x60210700",
    "expect": stock_hex(0x60210700, len(gap_reader)), "new": gap_reader.hex(),
    "why": "fault: reads unloaded Sec 3..4 gap 0x605b2200"
}]}, open(${JSON.stringify(FAULT_UNLOADED_READ)}, "w"))

# 3. Fault: ungated Sec 2 hook (appevent_any 0x602d70a6) jumping straight into Sec 6 ext (0x61225000)
sec6_spec = b.build_modules(cfg, dec, ["feature_sec6_ext"])[0]
site = 0x602d70a6
# Stock at 0x602d70a6 is 8 B: mov (16,sp),d0 (3B) + btst 33554432,d0 (5B)
jmp_to_s6 = asm("jmp target\\n", site, {"target": 0x61225000}) + b"\\xcb" * (8 - 5)
s6_cave = asm("mov (16,sp),d0\\nbtst 33554432,d0\\njmp back\\n", 0x61225000, {"back": 0x602d70ae})
sec6_spec["edits"].extend([
    {"kind": "0x100", "addr": hex(site), "expect": stock_hex(site, 8), "new": jmp_to_s6.hex(),
     "why": "fault: ungated Sec 2 -> Sec 6 hook"},
    {"kind": "0x100", "addr": "0x61225000", "expect": stock_hex(0x61225000, len(s6_cave)), "new": s6_cave.hex(),
     "why": "fault: Sec 6 target without section gate"},
])
json.dump(sec6_spec, open(${JSON.stringify(FAULT_UNGATED_SEC)}, "w"))

# 4. Fault: uninitialized non-.bss RAM busy flag at 0xa2aea604 (v0.5.2-test11-exp Screenshot S1 form)
# Returns 1 (acted) only if *(u32*)0xa2aea604 == 0; returns 0 (silently swallowed) if non-zero!
uninit_code = asm("mov (0xa2aea604),d0\\ncmp 0,d0\\nbne 1f\\nmov 1,d0\\nret [],4\\n1:\\nclr d0\\nret [],4\\n", 0x60210720)
json.dump({"camera": "E140", "components": ["0x100"], "edits": [{
    "kind": "0x100", "addr": "0x60210720",
    "expect": stock_hex(0x60210720, len(uninit_code)), "new": uninit_code.hex(),
    "why": "fault: assumes non-.bss 0xa2aea604 starts zeroed"
}]}, open(${JSON.stringify(FAULT_UNINIT_RAM)}, "w"))

# 5. MySet menu without vs with feature_myset_keep_btn
json.dump(b.build_modules(cfg, dec, ["feature_myset_menu"])[0], open(${JSON.stringify(MYSET_NO_KEEP)}, "w"))
json.dump(b.build_modules(cfg, dec, ["feature_myset_menu", "feature_myset_keep_btn"])[0], open(${JSON.stringify(MYSET_WITH_KEEP)}, "w"))
`);

try {
  // ---- Check 1: --strict on (cave-store / image-store) ----
  {
    const neg = runSessionCli([
      '--patch', FAULT_CAVE_STORE, '--strict', 'on',
      'call:0x60211000:d0=0x1234,frame=0/4',
    ]);
    assert.equal(neg.summary?.ok, true, `check 1 neg session should run: ${neg.stderr}`);
    const findings = neg.summary.strict?.findings || [];
    const cave = findings.find((f) => f.class === 'cave-store' && f.addr === '0x60211120');
    assert.ok(cave, `check 1 NEGATIVE FAILED: expected cave-store at 0x60211120, got ${JSON.stringify(findings)}`);
    console.log(`[PASS] Check 1 (strict) NEGATIVE: caught cave-store into Sec 1 ext (${cave.disasm} -> ${cave.addr})`);
  }

  // ---- Check 2: --loaded on (unloaded inter-section gap poison + fetch guard + unloaded-read) ----
  {
    const negCode = runSessionCli([
      '--patch', FAULT_UNLOADED_CODE, '--loaded', 'on', '--strict', 'on',
      'call:0x605b2100:frame=0/4',
    ]);
    const unloaded = negCode.summary?.patch_audit?.unloaded || [];
    assert.ok(
      unloaded.some((u) => u.at === '0x605b2100'),
      `check 2a NEGATIVE FAILED: expected patch_audit.unloaded at 0x605b2100, got ${JSON.stringify(unloaded)}`
    );
    assert.equal(negCode.summary?.ok, false, 'check 2a NEGATIVE FAILED: executing code in unloaded gap must fail');
    assert.match(negCode.stderr + JSON.stringify(negCode.summary?.errors), /does not load|stale RAM/i);
    console.log('[PASS] Check 2a (loaded) NEGATIVE: unloaded-gap code flagged in patch_audit & refused at fetch (S-STALERAM)');

    const negRead = runSessionCli([
      '--patch', FAULT_UNLOADED_READ, '--loaded', 'on', '--strict', 'on',
      'call:0x60210700:frame=0/4',
    ]);
    const uread = (negRead.summary?.strict?.findings || []).find(
      (f) => f.class === 'unloaded-read' && f.addr === '0x605b2200' && f.value === '0xa5a5a5a5'
    );
    assert.ok(uread, `check 2b NEGATIVE FAILED: expected unloaded-read 0xa5a5a5a5 at 0x605b2200, got ${JSON.stringify(negRead.summary?.strict?.findings)}`);
    console.log('[PASS] Check 2b (loaded) NEGATIVE: unloaded-gap read returned 0xa5a5a5a5 poison & triggered unloaded-read');
  }

  // ---- Check 3: --sec-ready (static ungated branch + runtime unready-run) ----
  {
    const neg = runSessionCli([
      '--patch', FAULT_UNGATED_SEC, '--sec-ready',
      'wait:500', 's1', 'wait:300',
    ]);
    const sr = neg.summary?.patch_audit?.sec_ready;
    const ungated = (sr?.findings || []).find((f) => f.class === 'ungated-branch' && f.from === 2 && f.to === 6);
    const unready = (sr?.findings || []).find((f) => f.class === 'unready-run' && f.section === 6);
    assert.ok(ungated, `check 3 NEGATIVE FAILED: expected static ungated-branch 2->6, got ${JSON.stringify(sr?.findings)}`);
    assert.ok(unready, `check 3 NEGATIVE FAILED: expected runtime unready-run in sec 6, got ${JSON.stringify(sr?.findings)}`);
    console.log(`[PASS] Check 3 (sec-ready) NEGATIVE: caught ungated Sec 2->6 branch (${ungated.site}) + runtime unready-run (${unready.site}, READY=${unready.word})`);
  }

  // ---- Check 4: OM_POISON_RAM=1 (non-.bss RAM junk at init) ----
  {
    const stepD0 = (res) => {
      for (const line of res.stdout.split('\n')) {
        if (!line.startsWith('{')) continue;
        const obj = JSON.parse(line);
        if (obj.token?.startsWith('call:') && obj.d0 !== undefined) return obj.d0;
      }
      return undefined;
    };
    const off = runSessionCli(['--patch', FAULT_UNINIT_RAM, 'call:0x60210720:frame=0/4'], { OM_POISON_RAM: '0' });
    const d0Off = stepD0(off);
    assert.equal(d0Off, '0x00000001', `check 4 baseline (poison off) expected d0=1, got ${d0Off}`);

    const on = runSessionCli(['--patch', FAULT_UNINIT_RAM, 'call:0x60210720:frame=0/4'], { OM_POISON_RAM: '1' });
    const d0On = stepD0(on);
    assert.equal(d0On, '0x00000000', `check 4 NEGATIVE FAILED: expected d0=0 (swallowed by 0xa5 poison), got ${d0On}`);
    console.log('[PASS] Check 4 (poison-ram) NEGATIVE: uninit 0xa2aea604 bug passed with poison=0 (d0=1), caught with OM_POISON_RAM=1 (d0=0)');
  }

  // ---- Positive check for Checks 1, 2, 3, 4 on the current full 51-module v0.5.2 stack ----
  {
    const pos = runSessionCli(
      [
        '--patch', FULL_EDITS, '--strict', 'on', '--loaded', 'on', '--sec-ready',
        'write:0xa272e470=ff01', 'wait:1500', 's1', 'wait:500', 'menu', 'wait:500', 'menu', 'wait:500',
      ],
      { OM_POISON_RAM: '1' }
    );
    assert.equal(pos.summary?.ok, true, `POSITIVE full v0.5.2 failed:\n${pos.stderr}`);
    assert.deepEqual(pos.summary.strict?.findings, [], `POSITIVE strict findings: ${JSON.stringify(pos.summary.strict?.findings)}`);
    assert.deepEqual(pos.summary.patch_audit?.unloaded, [], `POSITIVE unloaded ranges: ${JSON.stringify(pos.summary.patch_audit?.unloaded)}`);
    const ungated = (pos.summary.patch_audit?.sec_ready?.findings || []).filter((f) => f.class === 'ungated-branch');
    assert.deepEqual(ungated, [], `POSITIVE ungated branches: ${JSON.stringify(ungated)}`);
    // Verify current feature_screenshot's STP pointer in .bss (0xa2682cdc) starts zeroed even with OM_POISON_RAM=1
    const shotCheck = runSessionCli(
      ['--patch', FULL_EDITS, '--strict', 'on', 'write:0xa272e470=ff01', 'read:0xa2682cdc:4', 'read:0xa2aea604:4'],
      { OM_POISON_RAM: '1' }
    );
    const lines = shotCheck.stdout.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
    const stpHex = lines.find((l) => l.token === 'read:0xa2682cdc:4')?.hex;
    const oldHex = lines.find((l) => l.token === 'read:0xa2aea604:4')?.hex;
    assert.equal(stpHex, '00000000', `current STP (.bss) must start zero, got ${stpHex}`);
    assert.equal(oldHex, 'a5a5a5a5', `non-.bss 0xa2aea604 must be poisoned, got ${oldHex}`);
    const st = pos.summary.patch_audit.sec_ready.static;
    console.log(
      `[PASS] Checks 1–4 POSITIVE (current 51-module v0.5.2): 0 strict findings, 0 unloaded ranges, ` +
      `0 ungated branches (${st.crossings}/${st.gated} gated), OM_POISON_RAM=1 clean (STP=0, 0xa2aea604=a5a5a5a5)`
    );
  }

  // ---- Check 5: settings_diff across all 1,198 MySet sids ----
  async function runMysetDiff(label, editsPath) {
    const s = await openSession({ model: 'E140', patch: [editsPath], strict: 'on', loaded: 'on', say: () => {} });
    try {
      const st = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${label} ${t}: ${r.error}`); return r; };
      const call = (fn, regs, frame) => {
        const r = s.input({ type: 'debug', op: 'call', fn, regs, frame, limit: 50000000 });
        assert.ok(r.debug?.ok, `${label} call ${fn.toString(16)} failed`);
        return r.debug;
      };
      st('wait:2500');
      const allSids = readMysetSids(s);
      // Save slot 1 with aspect=3, then change aspect=1 and button functions 48/49
      st('SET:270=3'); st('wait:400');
      call(0x602c3338, { d0: 1 }, [0x40, 8]);
      st('wait:400');
      st('SET:270=1'); st('SET:48=34'); st('SET:49=44'); st('wait:400');
      const before = snapshotSettings(s, allSids);
      // Recall slot 1 (stock apply steps)
      call(0x602dad70, { d0: 1 }, [0xc0, 12]);
      call(0x602c8951, { d0: 1, d1: 3, a0: 0 }, [0xf0, 44]);
      const after = snapshotSettings(s, allSids);
      return { total: allSids.length, ...diffSettings(before, after, [270]) };
    } finally {
      try { s.close(); } catch {}
    }
  }

  const dNeg = await runMysetDiff('myset_no_keep', MYSET_NO_KEEP);
  const unexpIds = dNeg.unexpected.map((x) => x.sid);
  assert.ok(
    unexpIds.includes(48) && unexpIds.includes(49),
    `check 5 NEGATIVE FAILED: expected unexpected button sid diffs (48,49), got ${JSON.stringify(dNeg.unexpected)}`
  );
  console.log(`[PASS] Check 5 (settings_diff) NEGATIVE (without keep_btn): caught ${dNeg.unexpected.length} unexpected sid change(s) out of ${dNeg.total}: sids ${unexpIds.join(',')}`);

  const dPos = await runMysetDiff('myset_with_keep', MYSET_WITH_KEEP);
  assert.deepEqual(dPos.unexpected, [], `check 5 POSITIVE FAILED: unexpected diffs ${JSON.stringify(dPos.unexpected)}`);
  assert.ok(dPos.changed.some((x) => x.sid === 270 && x.after === 3), 'check 5 POSITIVE: aspect sid 270 must still restore to 3');
  console.log(`[PASS] Check 5 (settings_diff) POSITIVE (with keep_btn): 0 unexpected changes across ${dPos.total} sids (only sid 270: 1->3)`);

  console.log('\nALL PHASE 1 EMULATOR-GAP CHECKS PASSED (emulator-only)');
} catch (err) {
  keepTmp = true;
  console.error(`\nPHASE 1 CHECK FAILED (kept ${TMP}):`, err);
  process.exit(1);
}
