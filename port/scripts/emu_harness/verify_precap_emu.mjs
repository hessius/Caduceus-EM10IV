#!/usr/bin/env node
/**
 * om-emu verifier for feature_precap (--precap, Silent Sequential H pre-capture).
 * All results are emulator-only until camera-tested on E-M10 IV hardware.
 *
 *   node port/scripts/emu_harness/verify_precap_emu.mjs
 *   E140_EDITS=<path/to/edits.json> node port/scripts/emu_harness/verify_precap_emu.mjs
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(ME), '../../..');
const { omEmu } = await import('./om_emu.mjs');
const { openSession } = await import('./e140_session.mjs');

const DIST = path.join(ROOT, 'dist/v0.7.0L-precap');
const EDITS_JSON = process.env.E140_EDITS || path.join(ROOT, 'port/releases/v0.7.0L-precap/edits.json');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-precap-emu-'));
const CARD = path.join(TMP, 'card.bin');
const FULL = path.join(TMP, 'full.bin');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

const STOCK = fs.existsSync(path.join(ROOT, 'firmware/stock/OLY_E_140_1100_0000_0000.BIN'))
  ? path.join(ROOT, 'firmware/stock/OLY_E_140_1100_0000_0000.BIN')
  : '/Users/jbierling/Downloads/Olympus/OLY_E_140_1100_0000_0000.BIN';

const VTABLE_SLOTS = [
  ['0x60b3a82c', 'frame_done'],
  ['0x60b3b8d0', 'take_fail'],
  ['0x60b3a830', 'take_end'],
  ['0x60b3b5f0', 'cont_req'],
  ['0x60b3b4b0', 'tkpc_done'],
  ['0x60b3b4a4', 'tkp_done'],
];

const edits = JSON.parse(fs.readFileSync(EDITS_JSON, 'utf8')).edits;
const expectedHooks = VTABLE_SLOTS.map(([addrHex, label]) => {
  const hit = edits.find((e) => e.addr.toLowerCase() === addrHex.toLowerCase());
  assert.ok(hit, `missing edit for ${addrHex} (${label}) in ${EDITS_JSON}`);
  return { addr: Number(addrHex), addrHex, label, val: Buffer.from(hit.new, 'hex').readUInt32LE(0) };
});

let sessionOpts;
if (!process.env.E140_EDITS && fs.existsSync(path.join(DIST, 'DCOLYMP/E1409999.BIN'))) {
  const sums = path.join(DIST, 'SHA256SUMS.txt');
  for (const line of fs.readFileSync(sums, 'utf8').trim().split('\n')) {
    const [want, rel] = line.trim().split(/\s+/);
    assert.equal(sha256(fs.readFileSync(path.join(DIST, rel))), want, `SHA256 mismatch: ${rel}`);
  }
  console.log('[PASS] SHA256SUMS verified for dist/v0.7.0L-precap');
  const pkg = fs.readFileSync(path.join(DIST, 'DCOLYMP/E1409999.BIN'));
  const stock = fs.readFileSync(STOCK);
  assert.ok(pkg.length < stock.length);
  fs.writeFileSync(FULL, Buffer.concat([pkg, stock.subarray(pkg.length)]));
  sessionOpts = {
    model: 'E140',
    main: FULL,
    cardPut: [`EM10MOD\\LOOKS.BIN=${path.join(DIST, 'EM10MOD/LOOKS.BIN')}`],
  };
} else {
  sessionOpts = { model: 'E140', patch: [EDITS_JSON] };
}

const cardRes = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', CARD, '--model', 'E140', '--force'], {
  encoding: 'utf8',
  timeout: 120000,
});
assert.equal(cardRes.status, 0, cardRes.stderr);

const s = await openSession({ ...sessionOpts, card: CARD, say: () => {} });
const step = (tok) => {
  const r = s.step(tok);
  assert.equal(r.ok, true, `step ${tok} failed: ${JSON.stringify(r)}`);
  return r;
};
const rd = (addr, n) => Buffer.from(step(`read:0x${addr.toString(16)}:${n}`).hex, 'hex');
const rdU32 = (addr) => rd(addr, 4).readUInt32LE(0);
const wrU16 = (addr, v) => {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(v, 0);
  step(`write:0x${addr.toString(16)}=${b.toString('hex')}`);
};
const wrU32 = (addr, v) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(v >>> 0, 0);
  step(`write:0x${addr.toString(16)}=${b.toString('hex')}`);
};
const jpgs = () => (step('card-ls').card || []).filter((f) => /\.JPG$/i.test(f.path));

const readState = () => {
  const b = rd(0xa2794800, 144);
  return {
    want: b[0],
    installed: b[1],
    armed: b[2],
    failed: b[3],
    ring: b[4],
    commit: b[5],
    mode: b[7],
    fail: b[8],
    last_fail: b[9],
    h: b.readUInt16LE(10),
    hrd: b.readUInt16LE(14),
    kept: b.readUInt32LE(28),
    gone: b.readUInt32LE(32),
    committed: b.readUInt32LE(36),
    holds: b.readUInt32LE(40),
    tends: b.readUInt32LE(44),
    k: { shadow: b[92], snap: b[93], k0: b[94] },
    ctl: {
      st: b[100],
      rdy: b[101],
      take1: b[102],
      real_down: b[103],
      rel_ours: b[104],
      commits: b.readUInt32LE(128),
    },
    badge: rd(0xa27948fc, 1)[0],
  };
};

try {
  step('wait:3000');
  // The UI keeps key events that queue up in a 300-entry ring (set up by 0x602D80C7). The
  // emulator skips that set-up, so the ring has room for 0 and the second of two quick
  // events is lost. Set it up here the way the camera's own code does.
  assert.equal(rd(0x6224cbac, 2).readUInt16LE(0), 0, 'the emulator now sets up the UI ring itself: drop this');
  step('write:0x6224cba0=b0cb2462b0cb2462b0cb24622c010000');

  // 1. Verify all 6 Sec 5 CmpSqp_SequencePartsBase vtable hooks
  for (const h of expectedHooks) {
    assert.equal(rdU32(h.addr), h.val, `vtable mismatch at ${h.addrHex} (${h.label})`);
  }
  console.log(`[PASS] All 6 Sec 5 SeqBase vtable hooks match ${path.basename(EDITS_JSON)}`);

  // 1b. When checking dist/v0.7.0L-precap, confirm Setup -> Firmware reports Caduceus 0.7.0L
  if (!process.env.E140_EDITS && fs.existsSync(path.join(DIST, 'DCOLYMP/E1409999.BIN'))) {
    step('trace:0x6121bf00');
    for (const t of ['menu', 'down', 'down', 'down', 'down', 'down', 'right', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) {
      step(t);
    }
    const lbl = rd(0x6121bfb6, 9).toString('ascii');
    const ver = rd(0x6121bfa8, 14).toString('utf16le');
    assert.equal(lbl, 'Caduceus\0', `unexpected Body label ${JSON.stringify(lbl)}`);
    assert.equal(ver, '0.7.0L\0', `unexpected firmware version ${JSON.stringify(ver)}`);
    step('trace:off');
    step('s1');
    step('wait:600');
    console.log('[PASS] Setup -> Firmware reports Caduceus 0.7.0L');
  }

  // 2. Bind Delete -> 0x7C0A Pre-Capture & switch to Silent Sequential H
  const picker572 = rd(0x611b8bb0, 28);
  const nameTbl = picker572.readUInt32LE(12);
  const nameCnt = picker572.readUInt16LE(2);
  const namesBuf = rd(nameTbl, nameCnt * 12);
  assert.ok(
    Array.from({ length: nameCnt }, (_, i) => namesBuf.readUInt32LE(i * 12)).includes(0x7c0a),
    '0x7C0A missing from Delete picker name table',
  );
  step('trace:mem:0x60b3a800:4864:w');
  step('SET:572=31754');
  assert.equal(step('setting:572').setting.value, 0x7c0a);
  step('delete:down');
  step('wait:250');
  step('delete:up');
  step('wait:400');
  let st = readState();
  assert.equal(st.want, 1);
  assert.equal(st.badge, 2);

  // Switch Drive Mode to Silent Sequential H -> Ready (badge=1)
  step('down');
  step('wait:500');
  let foundReady = false;
  for (let i = 0; i < 14; i++) {
    step('right');
    step('wait:300');
    if (rd(0xa27948fc, 1)[0] === 1) {
      step('ok');
      step('wait:500');
      foundReady = true;
      break;
    }
  }
  assert.ok(foundReady, 'UI Drive navigation did not reach Silent Sequential H (badge=1)');
  st = readState();
  assert.equal(st.installed, 1);
  assert.equal(st.armed, 1);
  assert.equal(st.failed, 0);
  assert.equal(st.badge, 1);
  console.log('[PASS] Delete=0x7C0A armed in Silent Sequential H (badge=1 Ready)');

  // 3. Native MN10300 verification of RecCtrl (+0x2A8) suppression & sendRecordForContinuous
  const sendRecReq = path.join(TMP, 'send_rec_req.json');
  fs.writeFileSync(sendRecReq, JSON.stringify({
    fn: '0x6094870e',
    space: 'runtime',
    scratch: 1024,
    regs: { a0: 'scratch' },
  }));
  const sendRecRet = step(`call:@${sendRecReq}`);
  const sendSteps = sendRecRet.steps ?? sendRecRet.call?.steps;
  const sendStubs = sendRecRet.stubs ?? sendRecRet.call?.stubs ?? [];
  assert.ok(sendSteps > 0 && sendSteps < 30, `expected early return from 0x6094870e, took ${sendSteps} steps`);
  assert.deepEqual(sendStubs, [], '0x6094870e with RecCtrl==0 must invoke zero stubs');
  console.log(`[PASS] sendRecordForContinuous (0x6094870e) with *(seq+0x2A8)==0 early-returns in ${sendSteps} steps`);

  // Verify vtable wrappers suppress *(seq+0x2A8) when ring=1 && commit=0, and preserve it when commit=1
  const hookCont = expectedHooks.find((h) => h.label === 'cont_req').val;
  const hookTkpc = expectedHooks.find((h) => h.label === 'tkpc_done').val;
  const hookTkp = expectedHooks.find((h) => h.label === 'tkp_done').val;
  const le32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0, 0); return b.toString('hex'); };
  const probeHook = (label, fnAddr, stockAddr, { ring, commit }) => {
    const req = path.join(TMP, `probe_${label}_${ring}_${commit}.json`);
    const origSeqBase = rdU32(0x61facdd0);
    const origInflight = rd(0x61facd44, 2).toString('hex');
    const origSeqFlags = rd(0x61facd98, 4).toString('hex');
    const origDrive = rd(0x6223d974, 1).toString('hex');
    const origShock = rd(0x6223dae8, 1).toString('hex');
    const origState16 = rd(0xa2794800, 16).toString('hex');
    fs.writeFileSync(req, JSON.stringify({
      fn: `0x${fnAddr.toString(16)}`,
      space: 'runtime',
      frame: [0, 4],
      scratch: 2048,
      regs: { a0: 'scratch', a1: 'scratch+0x400' },
      stops: [`0x${stockAddr.toString(16)}`],
      mem: [
        ['scratch+0x248', '=scratch+0x500'],
        ['scratch+0x2a8', '=0xcafebabe'],
        ['0x61facdd0', '=scratch'],
        ['0x61facd44', '0100'],
        ['0x61facd98', '01000100'],
        ['0xa2794804', `${ring ? '01' : '00'}${commit ? '01' : '00'}0000`],
      ],
      read: [['scratch+0x2a8', 4]],
      restore: true,
    }));
    const r = step(`call:@${req}`);
    step(`write:0x61facdd0=${le32(origSeqBase)}`);
    step(`write:0x61facd44=${origInflight}`);
    step(`write:0x61facd98=${origSeqFlags}`);
    step(`write:0x6223d974=${origDrive}`);
    step(`write:0x6223dae8=${origShock}`);
    step(`write:0xa2794800=${origState16}`);
    const endKind = r.end ?? r.call?.end;
    const reads = r.reads ?? r.call?.reads ?? [];
    assert.equal(endKind, 'stop', `${label}: expected stop at stock 0x${stockAddr.toString(16)}, got ${JSON.stringify(r)}`);
    assert.equal(reads.length, 1);
    return Buffer.from(reads[0].hex, 'hex').readUInt32LE(0);
  };
  assert.equal(probeHook('cont_hold', hookCont, 0x6094e7a6, { ring: 1, commit: 0 }), 0, 'cont_req HOLD must clear RecCtrl');
  assert.equal(probeHook('tkpc_hold', hookTkpc, 0x6093d9c0, { ring: 1, commit: 0 }), 0, 'tkpc_done HOLD must clear RecCtrl');
  assert.equal(probeHook('tkp_hold', hookTkp, 0x6093d56b, { ring: 1, commit: 0 }), 0, 'tkp_done HOLD must clear RecCtrl');
  assert.equal(probeHook('cont_commit', hookCont, 0x6094e7a6, { ring: 1, commit: 1 }), 0xcafebabe, 'cont_req COMMIT must preserve RecCtrl');

  // Verify stack safety above entry sp: callers like 0x60900e5c allocate only 4 bytes before `calls (aN)`,
  // so (4, sp_entry) and (8, sp_entry) hold caller saved regs / return addr and must stay untouched.
  for (const [label, fnAddr, retPC] of [
    ['cont_req', hookCont, 0x6094e7a6],
    ['tkpc_done', hookTkpc, 0x6093d9c0],
    ['tkp_done', hookTkp, 0x6093d56b],
    ['frame_done', expectedHooks.find((h) => h.label === 'frame_done').val, 0x6092c598],
    ['take_fail', expectedHooks.find((h) => h.label === 'take_fail').val, 0x609491ce],
    ['take_end', expectedHooks.find((h) => h.label === 'take_end').val, 0x6092c7d2],
  ]) {
    const reqStk = path.join(TMP, `probe_stk_${label}.json`);
    const origSeqBase = rdU32(0x61facdd0);
    const origState16 = rd(0xa2794800, 16).toString('hex');
    fs.writeFileSync(reqStk, JSON.stringify({
      fn: `0x${fnAddr.toString(16)}`,
      space: 'runtime',
      frame: [0, 0],
      scratch: 2048,
      sp: 'scratch+0x700',
      regs: { a0: 'scratch', a1: 'scratch+0x400' },
      stops: [`0x${retPC.toString(16)}`],
      mem: [
        ['scratch+0x704', '11223344'],
        ['scratch+0x708', '55667788'],
        ['0x61facdd0', '00000000'],
        ['0xa2794804', '00000000'],
      ],
      read: [['scratch+0x704', 8]],
      restore: true,
    }));
    const rs = step(`call:@${reqStk}`);
    step(`write:0x61facdd0=${le32(origSeqBase)}`);
    step(`write:0xa2794800=${origState16}`);
    assert.equal(rs.end ?? rs.call?.end, 'stop', `${label}: stack probe failed to reach stock`);
    const sReads = rs.reads ?? rs.call?.reads ?? [];
    assert.equal(sReads[0].hex, '1122334455667788', `${label}: clobbered caller stack above sp_entry!`);
  }
  console.log('[PASS] All 6 vtable trampolines preserve caller stack (sp+4, sp+8) without clobber');
  const hookFrameDone = expectedHooks.find((h) => h.label === 'frame_done').val;
  const reqFd = path.join(TMP, 'probe_fd_flags.json');
  {
    const origSeqBase = rdU32(0x61facdd0);
    const origInflight = rd(0x61facd44, 2).toString('hex');
    const origSeqFlags = rd(0x61facd98, 4).toString('hex');
    const origDrive = rd(0x6223d974, 1).toString('hex');
    const origShock = rd(0x6223dae8, 1).toString('hex');
    const origState16 = rd(0xa2794800, 16).toString('hex');
    fs.writeFileSync(reqFd, JSON.stringify({
      fn: `0x${hookFrameDone.toString(16)}`,
      space: 'runtime',
      frame: [0, 4],
      scratch: 2048,
      regs: { a0: 'scratch' },
      stops: ['0x6092c598'],
      mem: [
        ['scratch+0x248', '=scratch+0x500'],
        ['0x61facdd0', '=scratch'],
        ['0x61facd44', '0100'],
        ['0x61facd98', '01000100'],
        ['0xa2794804', '01000000'],
      ],
      read: [['0x61facd98', 4]],
      restore: true,
    }));
    const rFd = step(`call:@${reqFd}`);
    step(`write:0x61facdd0=${le32(origSeqBase)}`);
    step(`write:0x61facd44=${origInflight}`);
    step(`write:0x61facd98=${origSeqFlags}`);
    step(`write:0x6223d974=${origDrive}`);
    step(`write:0x6223dae8=${origShock}`);
    step(`write:0xa2794800=${origState16}`);
    assert.equal(rFd.end ?? rFd.call?.end, 'stop', 'frame_done HOLD must reach 0x6092c598');
    const fReads = rFd.reads ?? rFd.call?.reads ?? [];
    assert.equal(Buffer.from(fReads[0].hex, 'hex').readUInt32LE(0), 0x10001, 'frame_done HOLD must NOT set 0x4000 in FW_SEQ_FLAGS');
  }
  console.log('[PASS] Native MN10300 probe: cont_req/tkpc_done/tkp_done zero RecCtrl on HOLD, preserve on COMMIT, frame_done never sets 0x4000');

  // 4. Test S1 hold + TRIG2WAIT -> RUN (verify k.shadow stays 0 and commit stays 0!)
  // Enable liveview scene so AF/AE can settle on s1:down if supported
  step('scene:on');
  step('wait:400');
  const preJpgs = jpgs().length;
  assert.equal(preJpgs, 0, `expected 0 JPGs before capture, got ${preJpgs}`);

  step('s1:down');
  step('wait:1200');
  st = readState();
  console.log(`[INFO] After s1:down+1200ms: take_state=${rd(0x62234e80, 2).readUInt16LE(0)} state=${JSON.stringify({ want: st.want, armed: st.armed, ring: st.ring, commit: st.commit, mode: st.mode, h: st.h, holds: st.holds, gone: st.gone, committed: st.committed, failed: st.failed, fail: st.fail, k: st.k, ctl: st.ctl })}`);

  // If TRIG2WAIT hasn't run automatically in this scene, nudge TRIG2WAIT to verify ctl WAIT->RUN key injection invariants
  const nudged = st.ctl.st === 1;
  if (nudged) {
    const idx0 = rdU32(0x622351d8);
    const evBuf = Buffer.alloc(4);
    evBuf[0] = 64;
    evBuf.writeUInt16LE(5, 2);
    step(`write:0x${(0x622351de + 4 * (idx0 & 1023)).toString(16)}=${evBuf.toString('hex')}`);
    wrU32(0x622351d8, (idx0 + 1) & 1023);
    wrU16(0x62234e80, 5);
    step('wait:250');
    st = readState();
    assert.equal(st.ctl.st, 3, `expected ctl.st=RUN(3) after TRIG2WAIT, got ${JSON.stringify(st.ctl)}`);
    assert.equal(st.k.shadow, 0, `FW_KEY_READ(257) returned non-zero after synthetic S2 inject: ${JSON.stringify(st.k)}`);
    assert.equal(st.ctl.commits, 0, `spurious commit after synthetic S2 inject: ${JSON.stringify(st.ctl)}`);
    assert.equal(st.commit, 0, `spurious precap.commit after synthetic S2 inject: ${st.commit}`);
    console.log('[PASS] Post-inject k.shadow==0 and ctl.commits==0 confirmed (no false S2 commit on half-press)');

    const idxH1 = rdU32(0x622351d8);
    evBuf.writeUInt16LE(25, 2); // PRECAP_ST_HSTAKE1
    step(`write:0x${(0x622351de + 4 * (idxH1 & 1023)).toString(16)}=${evBuf.toString('hex')}`);
    wrU32(0x622351d8, (idxH1 + 1) & 1023);
    step('wait:250');
  }

  // Wait during S1 hold (never pressing S2), then release S1
  step('wait:600');
  const holdJpgs = jpgs().length;
  assert.equal(holdJpgs, 0, `S1 half-press must write 0 JPGs to SD card, wrote ${holdJpgs}`);
  step('s1:up');
  if (nudged) {
    step('wait:150');
    const idxE = rdU32(0x622351d8);
    const evBuf = Buffer.alloc(4);
    evBuf[0] = 64;
    evBuf.writeUInt16LE(28, 2); // PRECAP_ST_HSEND
    step(`write:0x${(0x622351de + 4 * (idxE & 1023)).toString(16)}=${evBuf.toString('hex')}`);
    wrU32(0x622351d8, (idxE + 1) & 1023);
    wrU16(0x62234e80, 0);
  }
  step('wait:1000');

  const afterReleaseJpgs = jpgs().length;
  assert.equal(afterReleaseJpgs, 0, `Releasing S1 without S2 must write 0 JPGs to SD card, wrote ${afterReleaseJpgs}`);
  st = readState();
  console.log(`[INFO] After s1:up+1200ms: ${JSON.stringify({ h: st.h, holds: st.holds, gone: st.gone, committed: st.committed, tends: st.tends, failed: st.failed, fail: st.fail, ctl: st.ctl })}`);
  assert.equal(st.failed, 0, `expected failed=0 on cancel release, got fail=${st.fail} last_fail=${st.last_fail}`);
  assert.equal(st.h, 0, `expected 0 held frames after S1 cancel release, got h=${st.h}`);
  assert.equal(st.committed, 0, `expected 0 committed frames without S2, got ${st.committed}`);
  console.log(`[PASS] S1 half-press + release wrote 0 SD JPGs (holds=${st.holds}, gone=${st.gone}, failed=${st.failed})`);

  // Reset ctl to IDLE before PLAY if synthetic TRIG2WAIT left STOP waiting for real tends
  if (nudged) {
    step(`write:0x${(0xa2794800 + 100).toString(16)}=00`);
    step(`write:0x${(0xa2794800 + 4).toString(16)}=00`);
    step('wait:100');
  }

  // The camera must see both releases, or it stays half-pressed (play/menu dead on 0.7.0I)
  assert.equal(rd(0x61f9f2bc, 1)[0], 0, 'button state after letting go of the half-press');

  // Verify PLAY works cleanly after S1 cancel release and returns to Live View
  const pl = step('play');
  step('wait:1000');
  step('s1');
  step('wait:800');
  const lvBack = step('wait:10');
  assert.doesNotMatch(lvBack.gui, /SS_PLAY/, 'a half-press must leave playback');
  console.log(`[PASS] Playback entered and returned to Live View cleanly (play.gui=${pl.gui}, lv.gui=${lvBack.gui})`);

  // 5. Real S1 -> S2 full-press capture -> PLAY check
  step('s1:down');
  step('wait:600');
  step('s2:down');
  step('wait:1000');
  step('s2:up');
  step('s1:up');
  step('wait:2000');
  st = readState();
  console.log(`[INFO] After real S1+S2: ${JSON.stringify(st)}`);
  assert.equal(st.failed, 0, `expected failed=0 after real S1+S2 capture, got ${JSON.stringify(st)}`);
  const postFullJpgs = jpgs();
  assert.ok(postFullJpgs.length >= 1, `expected >= 1 JPG written after real S1+S2 capture, got ${postFullJpgs.length}`);
  const pl2 = step('play');
  step('wait:800');
  step('s1');
  step('wait:1200');
  console.log(`[PASS] Real S1+S2 wrote ${postFullJpgs.length} JPG(s) and PLAY succeeded cleanly (gui=${pl2.gui})`);

  // 6. Disarm via Delete button
  step('delete:down');
  step('wait:250');
  step('delete:up');
  step('wait:1000');
  st = readState();
  assert.equal(st.want, 0, `want!=0: ${JSON.stringify(st)}`);
  assert.equal(st.armed, 0, `armed!=0 (ts=${rd(0x62234e80,2).readUInt16LE(0)}, inf=${rd(0x61facd44,2).readUInt16LE(0)}, sh=${rd(0x61facd10,1)[0]}): ${JSON.stringify(st)}`);
  assert.equal(st.installed, 0);
  assert.equal(st.badge, 0);

  const sum = s.close();
  assert.equal(sum.ok, true, `session close errors: ${JSON.stringify(sum.errors)}`);
  assert.deepEqual(sum.errors, []);
  const memCounts = Object.entries(sum.traces?.counts || {}).filter(([k]) => k.includes('60b3a800'));
  for (const [k, v] of memCounts) {
    assert.equal(v, 0, `unexpected write to SeqBase vtable (${k}): ${v}`);
  }
  console.log('[PASS] Pre-Capture om-emu verification complete (emulator-only)');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
