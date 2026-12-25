#!/usr/bin/env node
/**
 * Comprehensive om-emu verifier for feature_crash_log (#142, EM10MOD/CRASH.BIN).
 * All runtime checks are emulator-only.
 *
 * Covers:
 *  1. RAM scratch write-probe: 0xa2ae8100..0xa2aea5b4 (9,396 B) untouched across boot/menu/S1/S2/play.
 *  2. C0 (cl_gate) closed path (both v2 bit 0 and legacy bit 5): 100% register/flag/mdr/lir/lar
 *     transparency vs stock 0x60059aab -> 0x60059ab1, record RAM untouched.
 *  3. C1 (cl_nmi) full record on CPU0, CPU1, CPU2 (both v2 Sec 1 tail and legacy Sec 6 ext):
 *     exact 3,132-B slot match, checksum, 2-ring E140 layout (CPU0 + CPU2 only, zeros on CPU1),
 *     E140 P[0..128] state block, 512-B stack, exact register/flag/mdr/lir/lar transparency.
 *  4. C1 fault causes (EXT_NMI, WATCHDOG_TIMEROVER, FATAL_SYSTEM_ERROR + MISSA/UNIMP/MEM/UNIMPEX).
 *  5. C1 re-entry / anti-loop: CRSH keeps first fault & increments O_LATER/cause/PC; BRSH no-ops;
 *     unknown CPU >= 3 no-ops.
 *  6. C1 pointer bounds & alignment guards: bad P handles/magic/echo, bad TCB (0/odd/non-RAM/end),
 *     negative tid, bad SP (0/unaligned/non-RAM/end), valid uncached SP alias.
 *  7. C2 (cl_first) on a real om-emu FAT32 SD card:
 *     - no record: 0 CRASH.BIN written, P+30=1, R untouched, LOOKS.BIN + CADLOG intact;
 *     - CPU0+CPU2 records + CPU1 garbage: writes exact 9,396-B EM10MOD/CRASH.BIN (slot 1 zeroed),
 *       clears RAM marks BEFORE write, P+30=1 prevents repeat, CADLOG still runs;
 *     - BRSH incomplete record: flushed & RAM mark cleared;
 *     - no EM10MOD/LOOKS.BIN on card: no CRASH.BIN written and RAM marks preserved.
 *  8. Decoder (port/scripts/e140_crash.py): decodes real card CRASH.BIN with --spec, checks
 *     build tag, symbolization (atlas + Caduceus edits), rings, P block, BRSH & checksum mismatch,
 *     and verifies TASKS matches stock 0x100 tables (0x613feff0, 0x614000b2, 0x614008aa).
 */
import { omEmu } from './om_emu.mjs';
import { tp } from './tmpdir.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession, firstAppEvent } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const CARD_MJS = omEmu('emu/bin/card.mjs');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-crashlog-'));
const EDITS_V2 = process.env.E140_EDITS || path.join(TMP, 'crash_log_v2.json');
const EDITS_LEG = path.join(TMP, 'crash_log_legacy.json');

// Verified E140 addresses (port/docs/crash_log.md)
const SITE = 0x60059aab;
// In-place hook span 0x60059aab..0x60059acd (2 debug prints replaced); the span ends at the CPU0 join point,
// the CPU1/CPU2/unknown-CPU path joins at STOP_N.
const SITE_END = 0x60059acd;
const STOP0 = SITE_END;
const STOP_N = 0x60059ae5;
const SITE_OLD_HEX = 'fcdcfc740760dd4e8afcfff01c3250801eaa00c927fcdc18750760dd398afcfff01c';
const R = 0xa2ae8100;
const FRAMES = 0x62ae8000;
const RING = 0xa26a089c;
const ABORT = 0xa26a0890;
const RECBLK = 0xa26a1aa4;
const TCB = [0x621a630c, 0x62661684, 0x6267c09c];
const STATE_LO = 0x622ca680;
const P_BASE = 0xa1b00000;
const P_POOL1_LO = 0xa1f8d800;
const P_POOL1_HI = 0xa1f98440;
const P_MAGIC = 0x50343145; // 'E14P'
const XCODE = 0x8ff000b0;
const SECT = 0xa272e474;
const GUARD = 0xa2aea5b4;      // write-in-progress word right after the 3 slots
const GUARD_MAGIC = 0x57524954;
const WMODE = 0xa2715ff0;
const ADDEC = 0x9a000000;

// Format constants (must match port/scripts/e140_crash.py)
const VERSION = 1;
const NCPU = 3;
const SLOT = 0xc3c;
const FILE_LEN = NCPU * SLOT;
const BODY = 0x18;
const MAGIC_OK = Buffer.from('CRSH');
const MAGIC_BUSY = Buffer.from('BRSH');
const O_SUM = 0x04;
const O_LATER = 0x08;
const O_INFO = 0x18;
const O_TCB = 0x28;
const O_P = 0x38;
const O_WMODE = 0x48;
const O_ADDEC = 0x54;
const O_SIZE = 0x64;
const O_FRAMES = 0x6c;
const O_RING0 = 0x12c;
const O_RINGN = 0x574;
const O_PSTATE = 0x9bc;
const O_STACK = 0xa3c;
const RING_LEN = 0x448;
const PSTATE_LEN = 0x80;
const STACK_LEN = 0x200;
const F_TID = 1, F_PH = 2, F_PM = 4, F_PSTATE = 8, F_RN = 32, F_STK = 64;
const ALL_FLAGS = F_TID | F_PH | F_PM | F_PSTATE | F_STK;

const hex = (n) => `0x${(n >>> 0).toString(16)}`;
const u32le = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0, 0);
  return b.toString('hex');
};

function crc32Str(s) {
  return zlib.crc32(Buffer.from(String(s))) >>> 0;
}

function checksum(slot) {
  let sum = 0;
  for (let o = BODY; o < SLOT; o += 4) {
    sum = (sum + slot.readUInt32LE(o)) >>> 0;
  }
  return sum;
}

// Build v2 + legacy specs (unless E140_EDITS provided for v2)
function buildSpecs() {
  const py = `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
mods = b.TARGETS['caduceus_both_full_ux_crash_log']
for layout, out in (('v2', ${JSON.stringify(EDITS_V2)}), ('legacy', ${JSON.stringify(EDITS_LEG)})):
    if layout == 'v2' and ${process.env.E140_EDITS ? 'True' : 'False'}:
        continue
    spec, _, _ = b.build_modules(cfg, bk[0x100]['dec'], mods, version='0.5', film_entry='both', layout=layout)
    json.dump(spec, open(out, 'w'))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`spec build failed:\n${r.stdout}\n${r.stderr}`);
}

buildSpecs();
const specV2 = JSON.parse(fs.readFileSync(EDITS_V2, 'utf8'));
const specLeg = JSON.parse(fs.readFileSync(EDITS_LEG, 'utf8'));
const BUILD_TAG = crc32Str(specV2.crash_log.version);

// Synthetic fixtures (placed in safe RAM ranges)
const STK_BASE = 0x62500000;
const SPS = [STK_BASE + 0x400, STK_BASE + 0x1400, STK_BASE + 0x2400];
const TCB_AT = 0x62200040;
const H_OK = ((P_POOL1_LO + 0x1000 - P_BASE) >>> 7); // valid handle inside pool1
const P_AT = (P_BASE + (H_OK << 7)) >>> 0;
assert.ok(P_AT >= P_POOL1_LO && P_AT < P_POOL1_HI, 'P_AT in pool1');

function mkFrames(pcOverride = null, spOverride = null) {
  const f = Buffer.alloc(0xc0);
  for (let c = 0; c < 3; c++) {
    const sp = spOverride && spOverride[c] !== undefined ? spOverride[c] : SPS[c];
    const pc = pcOverride && pcOverride[c] !== undefined ? pcOverride[c] : (0x60350000 + 0x111 * c);
    f.writeUInt32LE(0x7700 + c, 0x40 * c + 0);
    f.writeUInt32LE(sp >>> 0, 0x40 * c + 4);
    f.writeUInt32LE(0x0f01 + c, 0x40 * c + 8);
    f.writeUInt32LE(pc >>> 0, 0x40 * c + 12);
    f.writeUInt32LE(0xb0b0 + c, 0x40 * c + 16);
    for (let k = 0; k < 8; k++) {
      f.writeUInt32LE((0xd0000000 + 0x01010101 * (8 * c + k)) >>> 0, 0x40 * c + 0x20 + 4 * k);
    }
  }
  return f;
}

function mkRings() {
  // 2 rings at RING (0xa26a089c) and RING+0x448 (0xa26a0ce4), plus ABORT at -12 and RECBLK at +0x1208
  const r0 = Buffer.alloc(RING_LEN);
  const r2 = Buffer.alloc(RING_LEN);
  for (const [idx, buf] of [[0, r0], [1, r2]]) {
    buf.writeUInt16LE(250, 0);
    buf.writeUInt16LE(37, 2);
    buf.writeUInt16LE(3 + idx, 4);
    buf.writeUInt16LE(3 + idx, 6);
    const letters = 'IiFMPvV?';
    const stages = [60, 62, 91, 93, 101];
    for (let i = 0; i < 256; i++) {
      buf[8 + 4 * i] = letters.charCodeAt((i + idx) % 8);
      buf[8 + 4 * i + 1] = stages[i % 5];
      buf.writeUInt16LE(0x1001 + (i % 19), 8 + 4 * i + 2);
    }
    for (let i = 0; i < 16; i++) {
      buf.writeUInt32LE((0x0f0f0000 + 16 * idx + i) >>> 0, 0x408 + 4 * i);
    }
  }
  return { r0, r2 };
}

function mkStack(c1Addr = 0x603be46b) {
  const s = Buffer.alloc(0x3000);
  for (let i = 0; i < s.length; i += 4) s.writeUInt32LE((0x5a000000 + i) >>> 0, i);
  // Plant recognizable code addresses on CPU0's stack for decoder verification
  s.writeUInt32LE(0x603570f3, SPS[0] - STK_BASE + 0x18); // effect_key_map
  s.writeUInt32LE(c1Addr >>> 0, SPS[0] - STK_BASE + 0x30); // Caduceus code
  return s;
}

function mkPBlock(magic = P_MAGIC, hcopy = H_OK, looksPtr = 0xa1e01000) {
  const p = Buffer.alloc(256);
  p.writeUInt32LE(magic >>> 0, 0);
  p.writeUInt16LE(hcopy & 0xffff, 4);
  p[6] = 1; // sd_state = loaded
  p[7] = 1; // sd_tries = 1
  p.writeUInt32LE(looksPtr >>> 0, 8);
  p.writeUInt32LE(((4 << 16) | 8) >>> 0, 12); // ver=4, n=8
  p.writeUInt32LE(17, 16); // apply_count
  p.writeUInt32LE(5, 20);  // hsl_count
  p.writeUInt32LE((P_AT - 0x40) >>> 0, 24); // raw_ptr
  p[28] = 2; // lg_on = DEBUG.TXT absent
  p[29] = 0x03; // lg_sig
  p[30] = 0; // crash_done
  p.writeUInt32LE(1, 32); // lg_count
  p.writeUInt32LE(17, 36); // lg_last_apply
  p.writeUInt32LE(2, 40); // ring_idx
  return p;
}

function expectSlot(cpu, flags, fr, {
  tid = 31, tcbp = TCB_AT, handle = H_OK, pAddr = P_AT, looksPtr = 0xa1e01000,
  pbuf = null, stack = null, nmi = 4, syserr = 0x20, sect = 0x1ff, buildTag = BUILD_TAG,
  xcode = 0x33, addecVals = null,
} = {}) {
  const s = Buffer.alloc(SLOT);
  const { r0, r2 } = mkRings();
  const ad = addecVals || [0xc0de0000 + cpu, 0x0da7a000, 0x0da7a111, 0x5a5a0000 + cpu];
  s.writeUInt32LE((VERSION | (cpu << 8) | (flags << 16)) >>> 0, O_INFO);
  s.writeUInt32LE(nmi >>> 0, O_INFO + 4);
  s.writeUInt32LE(syserr >>> 0, O_INFO + 8);
  s.writeUInt32LE(tid >>> 0, O_INFO + 12);
  s.writeUInt32LE(tcbp >>> 0, O_TCB);
  s.writeUInt32LE(xcode >>> 0, O_TCB + 4);
  s.writeUInt32LE(sect >>> 0, O_TCB + 8);
  s.writeUInt32LE((144 | (handle << 16)) >>> 0, O_TCB + 12);
  s.writeUInt32LE(pAddr >>> 0, O_P);
  s.writeUInt32LE(looksPtr >>> 0, O_P + 4);
  s.writeUInt32LE(0xab07ab07 >>> 0, O_P + 8);
  s.writeUInt32LE(0xa6543210 >>> 0, O_P + 12);
  s.writeUInt32LE(3, O_WMODE);
  s.writeUInt32LE(0, O_WMODE + 4);
  s.writeUInt32LE(4, O_WMODE + 8);
  for (let i = 0; i < 4; i++) s.writeUInt32LE(ad[i] >>> 0, O_ADDEC + 4 * i);
  s.writeUInt32LE(SLOT, O_SIZE);
  s.writeUInt32LE(buildTag >>> 0, O_SIZE + 4);
  fr.copy(s, O_FRAMES);
  r0.copy(s, O_RING0);
  if (cpu === 2) r2.copy(s, O_RINGN);
  if (pbuf) pbuf.copy(s, O_PSTATE, 0, PSTATE_LEN);
  if (stack) stack.copy(s, O_STACK, 0, STACK_LEN);
  MAGIC_OK.copy(s, 0);
  s.writeUInt32LE(checksum(s), O_SUM);
  return s;
}

const INIT_REGS = {
  d0: 0, d1: 0x12345641, d2: 0x22220002, d3: 0x33330003,
  a0: 0x98e000a4, a1: 0x98e0008c, a2: 0xa2a20002, a3: 0xa3a30003,
};
const KEEP_REGS = ['d0', 'd1', 'd2', 'd3', 'a0', 'a1', 'a2', 'a3', 'sp', 'mdr', 'psw', 'lir', 'lar'];

function runC1(s, {
  cpu = 0, cpuw = null, rec = null, fr = null, handle = H_OK, pbuf = null,
  tcbp = TCB_AT, tid = 31, nmi = 4, syserr = 0x20, sect = 0x1ff,
  stk = null, extraMem = [],
} = {}) {
  const { r0, r2 } = mkRings();
  const frBuf = fr || mkFrames();
  const stkBuf = stk || mkStack();
  const pBytes = pbuf || mkPBlock();
  const recBuf = rec || Buffer.alloc(FILE_LEN, 0x99);
  const tcbBuf = Buffer.alloc(32);
  tcbBuf.writeInt16LE(tid, 16);
  const wmodeBuf = Buffer.alloc(12);
  wmodeBuf.writeUInt32LE(3, 0);
  wmodeBuf.writeUInt32LE(0, 4);
  wmodeBuf.writeUInt32LE(4, 8);

  const cid = (cpuw !== null ? cpuw : cpu) & 0xffff;
  const mem = [
    [hex(0x8050), u32le(cpuw !== null ? cpuw : ((0xbeef0000 | cpu) >>> 0))],
    [hex(0x8900), u32le(nmi)],
    [hex(0x8044), u32le(syserr)],
    [hex(XCODE), u32le(0x33)],
    [hex(SECT), u32le(sect)],
    [hex(WMODE), wmodeBuf.toString('hex')],
    [hex(FRAMES), frBuf.toString('hex')],
    [hex(ABORT), u32le(0xab07ab07)],
    [hex(RING), r0.toString('hex')],
    [hex(RING + RING_LEN), r2.toString('hex')],
    [hex(RECBLK), u32le(0xa6543210)],
    [hex(TCB[0]), u32le(cpu === 0 ? tcbp : 0x0bad0bad)],
    [hex(TCB[1]), u32le(cpu === 1 ? tcbp : 0x0bad0bad)],
    [hex(TCB[2]), u32le(cpu === 2 ? tcbp : 0x0bad0bad)],
    [hex(TCB_AT), tcbBuf.toString('hex')],
    [hex(STATE_LO), u32le((144 | (handle << 16)) >>> 0)],
    [hex(P_AT), pBytes.toString('hex')],
    [hex(STK_BASE), stkBuf.toString('hex')],
    [hex(R), recBuf.toString('hex')],
    ...extraMem,
  ];
  const r = s.input({
    type: 'debug', op: 'call', fn: SITE, frame: [0, 0], stops: [cid === 0 ? STOP0 : STOP_N],
    regs: INIT_REGS, mem, restore: true,
    read: [[hex(R), FILE_LEN]],
    limit: 200000,
  });
  assert.equal(r.debug?.ok, true, `runC1 failed: ${JSON.stringify(r.debug?.error || r.debug)}`);
  assert.equal(r.debug.end, 'stop', `did not stop at the join point: ${JSON.stringify(r.debug)}`);
  assert.equal(parseInt(r.debug.regs.pc, 16) >>> 0, cid === 0 ? STOP0 : STOP_N, 'pc != join point');
  return {
    cid,
    regs: r.debug.regs,
    steps: r.debug.steps,
    rec: Buffer.from(r.debug.reads[0].hex, 'hex'),
  };
}

// Registers the stock code after the span still reads (d2 = CPU id, d3/a2/a3/sp saved by the handler) must equal a
// stock run; d0/d1/a0/a1/mdr/psw are dead there (stock clobbers them with dbg_printf) but the patched path leaves them
// untouched, so they must still equal the input, and lir/lar/mdr must not move.
const LIVE_REGS = ['d2', 'd3', 'a2', 'a3', 'sp', 'lir', 'lar'];
let MDR_REF = null;
function assertRegsEqual(got, stock, label, cid) {
  const want = stock[cid === 0 ? 0 : 1];
  for (const k of LIVE_REGS) {
    const w = k === 'd2' ? '0x' + (cid >>> 0).toString(16).padStart(8, '0') : want[k];
    assert.equal(got[k], w, `${label}: reg ${k} mismatch got=${got[k]} want=${w}`);
  }
  for (const k of ['d0', 'd1', 'a1']) {   // a0 is dead and cl_nmi leaves its scratch value (every stock path reloads a0)
    assert.equal(parseInt(got[k], 16) >>> 0, INIT_REGS[k] >>> 0, `${label}: dead reg ${k} not preserved: ${got[k]}`);
  }
  if (MDR_REF === null) MDR_REF = got.mdr;
  assert.equal(got.mdr, MDR_REF, `${label}: mdr changed`);
}

// =========================================================================
// 1. RAM write-probe: 0xa2ae8100..0xa2aea5b4 untouched during normal camera use
// =========================================================================
async function testRamWriteProbe() {
  // Record area R..R+FILE_LEN plus the guard word (FILE_LEN + 4 B), filled BEFORE the first emulated step (before boot),
  // written through the uncached alias and verified through the uncached AND the cached alias (0x62ae8100) after every step.
  // om-emu has no 4K video, burst buffer or Wi-Fi: those stay camera-only (docs/crash_log.md section 10).
  const LEN = FILE_LEN + 4;
  const RC = (R - 0x40000000) >>> 0;   // cached alias 0x62ae8100
  const s = await openSession({ model: 'E140', patch: [], say: () => {} });
  try {
    const sentinel = Buffer.alloc(LEN, 0xa5);
    assert.equal(s.input({ type: 'debug', op: 'write', addr: R, hex: sentinel.toString('hex') }).debug?.ok, true, 'pre-boot write');
    let checks = 0;
    const verify = (what) => {
      for (const [name, addr] of [['uncached', R], ['cached', RC]]) {
        const q = s.input({ type: 'debug', op: 'read', addr, size: LEN });
        assert.equal(q.debug?.ok, true);
        const after = Buffer.from(q.debug.hex, 'hex');
        let changed = 0, first = -1;
        for (let i = 0; i < LEN; i++) if (after[i] !== 0xa5) { changed++; if (first < 0) first = i; }
        assert.equal(changed, 0, `RAM scratch ${name} ${hex(addr)} had ${changed} bytes modified (first at +${first}) after ${what}`);
        checks++;
      }
    };
    verify('pre-boot write');
    const done = [], skipped = [];
    let probeWhy = '';
    const steps = ['wait:50', 'wait:200', 'wait:600', 's1', 'wait:200', 's2', 'wait:800', 'menu', 'down', 'ok', 'menu',
      'play', 'play', 's1', 's2', 'wait:400',
      // burst approximation: repeated full presses without waiting for the buffer to drain
      's1', 's2', 's1', 's2', 's1', 's2', 'wait:600',
      // movie record button (names differ per om-emu version: unsupported ones are listed, not failed)
      'rec', 'wait:800', 'rec', 'wait:400',
      'wait:1500'];
    for (const step of steps) {
      let r;
      try { r = s.step(step); } catch (e) { r = { ok: false, why: String(e.message).slice(0, 200) }; if (!probeWhy) probeWhy = r.why; }
      if (!r.ok) { skipped.push(step); continue; }
      done.push(step);
      verify(`step ${step}`);
    }
    if (probeWhy) console.log(`   (probe: unsupported step: ${probeWhy})`);
    assert.ok(done.length >= 15, `probe ran only ${done.length} steps`);
    assert.equal(s.close().ok, true);
    console.log(`[PASS] 1. RAM write-probe: ${LEN} B (record ${FILE_LEN} B + guard word) at ${hex(R)} filled before boot; uncached and cached alias ${hex(RC)} untouched after each of ${done.length} steps (${checks} reads; boot, S1/S2, 3-shot back-to-back burst approximation, menu, playback${skipped.length ? '; unsupported in om-emu: ' + [...new Set(skipped)].join(',') : ''}). NOT covered: 4K video, real burst buffers, Wi-Fi, USB, camera-only DMA`);
  } finally {
    try { s.close(); } catch {}
  }
}

// =========================================================================
// 2-6. C0 (cl_gate) + C1 (cl_nmi) full matrix (v2 AND legacy)
// =========================================================================
async function testC0C1(editsPath, label, layout) {
  // First capture stock baseline registers at BACK
  const sStock = await openSession({ model: 'E140', patch: [], say: () => {} });
  let stockRegs;
  try {
    assert.equal(sStock.step('wait:600').ok, true);
    // Stock runs through both dbg_printf calls (stock bytes of the span asserted by the builder too).
    const chk = Buffer.from(sStock.input({ type: 'debug', op: 'read', addr: SITE, size: 34 }).debug.hex, 'hex');
    assert.equal(chk.toString('hex'), SITE_OLD_HEX, 'stock span bytes');
    stockRegs = [runC1(sStock, { cpu: 0 }).regs, runC1(sStock, { cpu: 1 }).regs];
    assert.equal(sStock.close().ok, true);
  } finally {
    try { sStock.close(); } catch {}
  }

  const s = await openSession({ model: 'E140', patch: [editsPath], say: () => {} });
  try {
    assert.equal(s.step('wait:600').ok, true);
    firstAppEvent(s);
    const fr = mkFrames();
    const stk = mkStack();
    const snap = (sp) => stk.subarray(sp - STK_BASE, sp - STK_BASE + STACK_LEN);
    const pbuf = mkPBlock();
    const sent = Buffer.alloc(FILE_LEN, 0x99);

    // Check if om-emu's debugger write actually updates 0x8900/0x8044/0x8ff000b0/0x9a000008, or if MMIO returns 0
    // (we inspect what our run reads so our expectations match real om-emu MMIO mapping if any register is read-only)
    const probeRegs = s.input({
      type: 'debug', op: 'call', fn: SITE, frame: [0, 0], stops: [STOP0],
      regs: INIT_REGS,
      mem: [[hex(0x8050), u32le(0xbeef0000)], [hex(SECT), u32le(0)], [hex(R), sent.toString('hex')]],
      restore: true, read: [[hex(R), FILE_LEN]],
    });
    assert.equal(probeRegs.debug?.ok, true);

    // 2. C0 gate closed tests
    const closedMasks = layout === 'v2' ? [0x000, 0x1fe] : [0x000, 0x01f, 0x1df];
    for (const mask of closedMasks) {
      for (let cpu = 0; cpu < 3; cpu++) {
        const res = runC1(s, { cpu, sect: mask });
        assertRegsEqual(res.regs, stockRegs, `${label} gate closed sect=${hex(mask)} cpu=${cpu}`, res.cid);
        assert.deepEqual(res.rec, sent, `${label} gate closed must not touch RAM`);
      }
    }

    // Program om-emu's built-in lab-stub window (0x89900000, refs/om-emu/emu/src/dev/stub.mjs)
    // to allow 0x9a000000..0x9a000300 and preset all 3 CPUs' 4 ADDEC registers!
    const STUB_BASE = 0x89900000;
    const allowSlot = Buffer.alloc(12);
    allowSlot.writeUInt32LE(ADDEC >>> 0, 0);
    allowSlot.writeUInt32LE(0x300, 4);
    allowSlot.writeUInt32LE(1, 8);
    // Find first free allow slot and free preset slots
    const curAllow = Buffer.from(s.input({ type: 'debug', op: 'read', addr: STUB_BASE + 0x100, size: 32 * 12 }).debug.hex, 'hex');
    let aIdx = 0;
    while (aIdx < 32 && (curAllow.readUInt32LE(aIdx * 12 + 8) & 1)) aIdx++;
    assert.ok(aIdx < 32, 'no free lab-stub allow slot');
    assert.equal(s.input({ type: 'debug', op: 'write', addr: STUB_BASE + 0x100 + aIdx * 12, hex: allowSlot.toString('hex') }).debug?.ok, true);

    const curPreset = Buffer.from(s.input({ type: 'debug', op: 'read', addr: STUB_BASE + 0x400, size: 128 * 16 }).debug.hex, 'hex');
    let pIdx = 0;
    const nextPreset = () => {
      while (pIdx < 128 && (curPreset.readUInt32LE(pIdx * 16 + 12) & 1)) pIdx++;
      assert.ok(pIdx < 128, 'no free lab-stub preset slot');
      return pIdx++;
    };
    for (let c = 0; c < 3; c++) {
      const vals = [0xc0de0000 + c, 0x0da7a000, 0x0da7a111, 0x5a5a0000 + c];
      for (let k = 0; k < 4; k++) {
        const idx = nextPreset();
        const pe = Buffer.alloc(16);
        pe.writeUInt32LE((ADDEC + 0x100 * c + 8 + 4 * k) >>> 0, 0);
        pe.writeUInt32LE(vals[k] >>> 0, 4);
        pe.writeUInt32LE(0, 8);
        pe.writeUInt32LE(1, 12);
        assert.equal(s.input({ type: 'debug', op: 'write', addr: STUB_BASE + 0x400 + idx * 16, hex: pe.toString('hex') }).debug?.ok, true);
      }
    }

    // Helper: confirm MMIO registers reflect back on reads
    const mmioProbe = s.input({
      type: 'debug', op: 'call', fn: SITE, frame: [0, 0], stops: [STOP0],
      regs: INIT_REGS,
      mem: [
        [hex(0x8050), u32le(0xbeef0000)],
        [hex(0x8900), u32le(4)], [hex(0x8044), u32le(0x20)],
        [hex(XCODE), u32le(0x33)],
        [hex(SECT), u32le(0)],
      ],
      restore: true,
      read: [[hex(0x8900), 4], [hex(0x8044), 4], [hex(XCODE), 4], [hex(ADDEC + 8), 16]],
    });
    const mmioNmiOk = Buffer.from(mmioProbe.debug.reads[0].hex, 'hex').readUInt32LE(0) === 4;
    const mmioSysOk = Buffer.from(mmioProbe.debug.reads[1].hex, 'hex').readUInt32LE(0) === 0x20;
    const mmioXcOk = Buffer.from(mmioProbe.debug.reads[2].hex, 'hex').readUInt32LE(0) === 0x33;
    const mmioAdOk = Buffer.from(mmioProbe.debug.reads[3].hex, 'hex').readUInt32LE(0) === 0xc0de0000;
    assert.ok(mmioNmiOk && mmioSysOk && mmioXcOk && mmioAdOk, `MMIO probe failed: nmi=${mmioNmiOk} sys=${mmioSysOk} xc=${mmioXcOk} ad=${mmioAdOk}`);
    const effNmi = (v) => v;
    const effSys = (v) => v;
    const effXc = (v) => v;
    const effAd = (c) => [0xc0de0000 + c, 0x0da7a000, 0x0da7a111, 0x5a5a0000 + c];

    function checkSlot(name, res, cpu, wantSlot, baseRec = sent) {
      assertRegsEqual(res.regs, stockRegs, `${label} ${name}`, res.cid);
      const exp = Buffer.from(baseRec);
      if (wantSlot) wantSlot.copy(exp, cpu * SLOT);
      if (!res.rec.equals(exp)) {
        const diffs = [];
        for (let o = 0; o < FILE_LEN && diffs.length < 6; o += 4) {
          const g = res.rec.readUInt32LE(o), w = exp.readUInt32LE(o);
          if (g !== w) diffs.push(`${hex(o)}:got=${hex(g)},want=${hex(w)}`);
        }
        assert.fail(`${label} ${name} RAM mismatch: ${diffs.join(' ')}`);
      }
    }

    // 3. Full records on CPU0, CPU1, CPU2 (note: CPU2 has F_RN, CPU0 & CPU1 do NOT on E140!)
    const openMask = layout === 'v2' ? 0x001 : 0x020; // minimum COPIED bit needed
    for (const [cpu, sect] of [[0, 0x1ff], [1, 0x1ff], [2, 0x1ff], [0, openMask]]) {
      const res = runC1(s, { cpu, sect, fr, stk, pbuf });
      const flags = ALL_FLAGS | (cpu === 2 ? F_RN : 0);
      const want = expectSlot(cpu, flags, fr, {
        pbuf, stack: snap(SPS[cpu]), sect,
        nmi: effNmi(4), syserr: effSys(0x20), xcode: effXc(0x33), addecVals: effAd(cpu),
      });
      checkSlot(`CPU${cpu} full sect=${hex(sect)}`, res, cpu, want);
    }

    // 4. Fault causes
    for (const [cname, nmi, syserr] of [
      ['EXT_NMI', 1, 0],
      ['WATCHDOG_TIMEROVER', 2, 0],
      ['FATAL_MISSA', 4, 4],
      ['FATAL_UNIMP', 4, 8],
      ['FATAL_MEM', 4, 0x20],
      ['FATAL_UNIMPEX', 4, 0x200],
    ]) {
      const res = runC1(s, { cpu: 0, nmi, syserr, fr, stk, pbuf });
      const want = expectSlot(0, ALL_FLAGS, fr, {
        pbuf, stack: snap(SPS[0]),
        nmi: effNmi(nmi), syserr: effSys(syserr), xcode: effXc(0x33), addecVals: effAd(0),
      });
      checkSlot(`cause ${cname}`, res, 0, want);
    }

    // 5. Bad pointers & alignment guards
    const NOP = ALL_FLAGS & ~(F_PH | F_PM | F_PSTATE);
    const badCases = [
      ['handle=0', { handle: 0 }, { flags: NOP, handle: 0, pAddr: 0, looksPtr: 0, pbuf: null }],
      ['handle=0xffff', { handle: 0xffff }, { flags: NOP, handle: 0xffff, pAddr: 0, looksPtr: 0, pbuf: null }],
      ['handle below pool1', { handle: 1 }, { flags: NOP, handle: 1, pAddr: 0, looksPtr: 0, pbuf: null }],
      ['handle past pool1', { handle: ((P_POOL1_HI - P_BASE) >>> 7) + 1 }, { flags: NOP, handle: ((P_POOL1_HI - P_BASE) >>> 7) + 1, pAddr: 0, looksPtr: 0, pbuf: null }],
      ['P magic wrong', { pbuf: mkPBlock(0x58585858, H_OK) }, { flags: ALL_FLAGS & ~(F_PM | F_PSTATE), looksPtr: 0, pbuf: null }],
      ['P handle echo wrong', { pbuf: mkPBlock(P_MAGIC, H_OK + 1) }, { flags: ALL_FLAGS & ~(F_PM | F_PSTATE), looksPtr: 0, pbuf: null }],
      ['TCB null', { tcbp: 0 }, { flags: ALL_FLAGS & ~F_TID, tid: -1, tcbp: 0, pbuf }],
      ['TCB odd', { tcbp: TCB_AT + 1 }, { flags: ALL_FLAGS & ~F_TID, tid: -1, tcbp: TCB_AT + 1, pbuf }],
      ['TCB outside RAM', { tcbp: 0x98e00000 }, { flags: ALL_FLAGS & ~F_TID, tid: -1, tcbp: 0x98e00000, pbuf }],
      ['TCB end of RAM', { tcbp: 0x67ffff00 }, { flags: ALL_FLAGS & ~F_TID, tid: -1, tcbp: 0x67ffff00, pbuf }],
      ['tid negative', { tid: -3 }, { flags: ALL_FLAGS, tid: -3, pbuf }],
    ];
    for (const [name, kw, ex] of badCases) {
      const res = runC1(s, { cpu: 0, fr, stk, pbuf, ...kw });
      const { flags, ...rest } = ex;
      const want = expectSlot(0, flags, fr, {
        stack: snap(SPS[0]),
        nmi: effNmi(4), syserr: effSys(0x20), xcode: effXc(0x33), addecVals: effAd(0),
        ...rest,
      });
      checkSlot(name, res, 0, want);
    }

    // Bad SPs in frame
    for (const [name, spv] of [
      ['SP unaligned', SPS[0] + 2],
      ['SP outside RAM', 0x40001000],
      ['SP end of RAM', 0x68000000 - STACK_LEN + 4],
      ['SP null', 0],
    ]) {
      const fr2 = mkFrames(null, { 0: spv });
      const res = runC1(s, { cpu: 0, fr: fr2, stk, pbuf });
      const want = expectSlot(0, ALL_FLAGS & ~F_STK, fr2, {
        pbuf, stack: null,
        nmi: effNmi(4), syserr: effSys(0x20), xcode: effXc(0x33), addecVals: effAd(0),
      });
      checkSlot(name, res, 0, want);
    }

    // Valid uncached SP alias
    const ustkAddr = 0xa2300000;
    const ustk = Buffer.alloc(STACK_LEN);
    for (let i = 0; i < STACK_LEN; i++) ustk[i] = i & 0xff;
    const frUnc = mkFrames(null, { 0: ustkAddr });
    const resUnc = runC1(s, {
      cpu: 0, fr: frUnc, stk, pbuf,
      extraMem: [[hex(ustkAddr), ustk.toString('hex')]],
    });
    checkSlot('SP uncached alias', resUnc, 0, expectSlot(0, ALL_FLAGS, frUnc, {
      pbuf, stack: ustk,
      nmi: effNmi(4), syserr: effSys(0x20), xcode: effXc(0x33), addecVals: effAd(0),
    }));

    // 6. Re-entry & anti-loop
    const first = expectSlot(0, ALL_FLAGS, fr, {
      pbuf, stack: snap(SPS[0]),
      nmi: effNmi(4), syserr: effSys(0x20), xcode: effXc(0x33), addecVals: effAd(0),
    });
    const rec0 = Buffer.from(sent);
    first.copy(rec0, 0);
    const frLater = mkFrames({ 0: 0x60059cec });
    const resLater1 = runC1(s, { cpu: 0, rec: rec0, fr: frLater, nmi: 2, syserr: 0x20 });
    const w1 = Buffer.from(first);
    w1.writeUInt32LE(1, O_LATER);
    w1.writeUInt32LE(effNmi(2) >>> 0, O_LATER + 4);
    w1.writeUInt32LE(effSys(0x20) >>> 0, O_LATER + 8);
    w1.writeUInt32LE(0x60059cec, O_LATER + 12);
    checkSlot('second NMI keeps first fault & counts', resLater1, 0, w1, rec0);

    const rec1 = Buffer.from(rec0); w1.copy(rec1, 0);
    const resLater2 = runC1(s, { cpu: 0, rec: rec1, fr: frLater, nmi: 6, syserr: 0x208 });
    const w2 = Buffer.from(w1);
    w2.writeUInt32LE(2, O_LATER);
    w2.writeUInt32LE(effNmi(6) >>> 0, O_LATER + 4);
    w2.writeUInt32LE(effSys(0x208) >>> 0, O_LATER + 8);
    w2.writeUInt32LE(0x60059cec, O_LATER + 12);
    checkSlot('third NMI increments count', resLater2, 0, w2, rec1);

    // Busy (BRSH) slot -> anti-loop no-op
    const recBusy = Buffer.from(sent);
    MAGIC_BUSY.copy(recBusy, 0);
    const resBusy = runC1(s, { cpu: 0, rec: recBusy, fr, stk, pbuf });
    checkSlot('BRSH anti-loop no-op', resBusy, 0, null, recBusy);

    // Unknown CPU ID -> no-op
    for (const badCpu of [3, 0xffff]) {
      const resBad = runC1(s, { cpu: 0, cpuw: badCpu, rec: sent, fr, stk, pbuf });
      checkSlot(`unknown CPU ${hex(badCpu)} no-op`, resBad, 0, null, sent);
    }

    assert.equal(s.close().ok, true);
    console.log(`[PASS] C0+C1 (${label}): gate closed/open, CPU0/1/2 full, 6 fault causes, 16 pointer/SP guards, re-entry, BRSH anti-loop, bad CPU (mmio: nmi=${mmioNmiOk}, sys=${mmioSysOk}, xc=${mmioXcOk}, ad=${mmioAdOk})`);
    return { first, fr, stk, pbuf, effNmi, effSys, effXc, effAd };
  } finally {
    try { s.close(); } catch {}
  }
}

// =========================================================================
// 7. C2 (cl_first) end-to-end on real om-emu FAT32 SD card + 8. Decoder
// =========================================================================
function makeCard(name, { withLooks = true, withDebug = false } = {}) {
  const baseCard = tp('e140_test_card.bin');
  if (!fs.existsSync(baseCard)) {
    const r = spawnSync('node', [CARD_MJS, 'new', baseCard, '--model', 'E140', '--force'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 0, r.stderr);
  }
  const card = path.join(TMP, `${name}.bin`);
  fs.copyFileSync(baseCard, card);
  if (withLooks) {
    const looksPath = path.join(TMP, 'looks_v4.bin');
    if (!fs.existsSync(looksPath)) {
      const py = `
import sys; sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
open(${JSON.stringify(looksPath)}, 'wb').write(build_looks_bin(DIAGNOSTIC_LOOKS[:4], force_v4=True))
`;
      const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
    }
    const r = spawnSync('node', [CARD_MJS, 'put', card, looksPath, 'EM10MOD/LOOKS.BIN'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  }
  if (withDebug) {
    const dbg = path.join(TMP, 'debug.txt');
    fs.writeFileSync(dbg, '1\n');
    const r = spawnSync('node', [CARD_MJS, 'put', card, dbg, 'EM10MOD/DEBUG.TXT'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  }
  return card;
}

function cardGet(card, relPath, outFile) {
  const r = spawnSync('node', [CARD_MJS, 'get', card, relPath, outFile], { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0;
}

function readPAddr(s) {
  const q = s.input({ type: 'debug', op: 'read', addr: STATE_LO, size: 4 });
  assert.equal(q.debug?.ok, true);
  const h = Buffer.from(q.debug.hex, 'hex').readUInt16LE(2);
  return h ? ((P_BASE + (h << 7)) >>> 0) : 0;
}

async function testC2AndDecoder() {
  // C2-1: No crash record -> no CRASH.BIN created, P+30 == 1, R untouched
  {
    const card = makeCard('c2_norec', { withLooks: true, withDebug: false });
    const s = await openSession({ model: 'E140', patch: [EDITS_V2], card, say: () => {} });
    try {
      const sent = Buffer.alloc(FILE_LEN, 0x99);
      assert.equal(s.input({ type: 'debug', op: 'write', addr: R, hex: sent.toString('hex') }).debug?.ok, true);
      for (const t of ['wait:800', 's1', 'wait:200', 's2', 'wait:400']) assert.equal(s.step(t).ok, true, `c2_norec ${t}`);
      const pAddr = readPAddr(s);
      assert.ok(pAddr >= P_POOL1_LO && pAddr < P_POOL1_HI, `c2_norec P invalid: ${hex(pAddr)}`);
      const pHdr = Buffer.from(s.input({ type: 'debug', op: 'read', addr: pAddr, size: 32 }).debug.hex, 'hex');
      assert.equal(pHdr[6], 1, 'P_SD_STATE == 1');
      assert.equal(pHdr[30], 1, 'P_CRASH_DONE == 1');
      assert.equal(pHdr[28], 2, 'P_LGON == 2 (debug_log still ran!)');
      const rAfter = Buffer.from(s.input({ type: 'debug', op: 'read', addr: R, size: FILE_LEN }).debug.hex, 'hex');
      assert.deepEqual(rAfter, sent, 'c2_norec must leave R untouched');
      assert.equal(s.close().ok, true);
    } finally { try { s.close(); } catch {} }
    assert.equal(cardGet(card, 'EM10MOD/CRASH.BIN', path.join(TMP, 'should_not_exist.bin')), false, 'CRASH.BIN must not exist when no record');
    console.log('[PASS] C2-1 no record: 0 CRASH.BIN written, P+30=1, R untouched, LOOKS.BIN + debug_log intact');
  }

  // C2-2: Real C1 on CPU0 + CPU2 -> C2 flush to EM10MOD/CRASH.BIN on real SD card -> Decoder check!
  const crashOut = path.join(TMP, 'CRASH_c2.bin');
  let expectedFile;
  {
    const card = makeCard('c2_flush', { withLooks: true, withDebug: true });
    const s = await openSession({ model: 'E140', patch: [EDITS_V2], card, say: () => {} });
    try {
      assert.equal(s.step('wait:600').ok, true);
      firstAppEvent(s);
      // Program lab-stub window for ADDEC (0x9a000000..0x9a000300) so C1 can run cleanly here too
      const STUB_BASE = 0x89900000;
      const curAllow = Buffer.from(s.input({ type: 'debug', op: 'read', addr: STUB_BASE + 0x100, size: 32 * 12 }).debug.hex, 'hex');
      let aIdx = 0;
      while (aIdx < 32 && (curAllow.readUInt32LE(aIdx * 12 + 8) & 1)) aIdx++;
      const allowSlot = Buffer.alloc(12);
      allowSlot.writeUInt32LE(ADDEC >>> 0, 0); allowSlot.writeUInt32LE(0x300, 4); allowSlot.writeUInt32LE(1, 8);
      assert.equal(s.input({ type: 'debug', op: 'write', addr: STUB_BASE + 0x100 + aIdx * 12, hex: allowSlot.toString('hex') }).debug?.ok, true);
      // Plant CPU0 + CPU2 real C1 records in RAM (leave CPU1 as 0x99 garbage)
      const c1Addr = parseInt(specV2.crash_log.c1.addr, 16);
      const fr = mkFrames({ 0: (c1Addr + 0x20) >>> 0, 2: 0x603f1cff });
      const stk = mkStack(c1Addr + 0x40);
      const pbuf = mkPBlock();
      const sent = Buffer.alloc(FILE_LEN, 0x99);
      const rCpu0 = runC1(s, { cpu: 0, rec: sent, fr, stk, pbuf });
      const rBoth = runC1(s, { cpu: 2, rec: rCpu0.rec, fr, stk, pbuf });
      // Verify slot 0 = CRSH, slot 1 = 0x99, slot 2 = CRSH
      assert.deepEqual(rBoth.rec.subarray(0, 4), MAGIC_OK);
      assert.equal(rBoth.rec[SLOT], 0x99);
      assert.deepEqual(rBoth.rec.subarray(2 * SLOT, 2 * SLOT + 4), MAGIC_OK);

      // Write both slots into live uncached RAM R, reset P+30 = 0 (since wait:600 may already have booted sd_gate)
      assert.equal(s.input({ type: 'debug', op: 'write', addr: R, hex: rBoth.rec.toString('hex') }).debug?.ok, true);
      const pAddr = readPAddr(s);
      assert.ok(pAddr >= P_POOL1_LO && pAddr < P_POOL1_HI, 'P already initialized');
      // Force sd_gate to re-enter once (simulate fresh post-crash boot with LOOKS.BIN loaded & P+30=0, P_LGON=0)
      assert.equal(s.input({ type: 'debug', op: 'write', addr: pAddr + 28, hex: '000000' }).debug?.ok, true);
      // Trigger appevent via half-press (s1)
      for (const t of ['s1', 'wait:400', 's2', 'wait:400']) assert.equal(s.step(t).ok, true, `c2_flush ${t}`);

      // Verify RAM marks CLEARED to 0 on slots 0 and 2, untouched (0x99) on slot 1, body bytes intact
      const rAfter = Buffer.from(s.input({ type: 'debug', op: 'read', addr: R, size: FILE_LEN }).debug.hex, 'hex');
      assert.equal(rAfter.readUInt32LE(0), 0, 'slot 0 RAM mark must be cleared');
      assert.equal(rAfter.readUInt32LE(SLOT), 0x99999999, 'slot 1 unmarked RAM must be untouched');
      assert.equal(rAfter.readUInt32LE(2 * SLOT), 0, 'slot 2 RAM mark must be cleared');
      assert.deepEqual(rAfter.subarray(4, SLOT), rBoth.rec.subarray(4, SLOT), 'slot 0 body untouched');
      const pHdr = Buffer.from(s.input({ type: 'debug', op: 'read', addr: pAddr, size: 32 }).debug.hex, 'hex');
      assert.equal(pHdr[30], 1, 'P_CRASH_DONE == 1');
      assert.equal(pHdr[28], 1, 'P_LGON == 1 (DEBUG.TXT still processed)');
      const gAfter = Buffer.from(s.input({ type: 'debug', op: 'read', addr: GUARD, size: 4 }).debug.hex, 'hex');
      assert.equal(gAfter.readUInt32LE(0), 0, 'write-in-progress guard must be cleared after a completed write');

      expectedFile = Buffer.alloc(FILE_LEN, 0);
      rBoth.rec.copy(expectedFile, 0, 0, SLOT);
      rBoth.rec.copy(expectedFile, 2 * SLOT, 2 * SLOT, 3 * SLOT);
      assert.equal(s.close().ok, true);
    } finally { try { s.close(); } catch {} }

    assert.equal(cardGet(card, 'EM10MOD/CRASH.BIN', crashOut), true, 'EM10MOD/CRASH.BIN must exist on card');
    const gotFile = fs.readFileSync(crashOut);
    assert.equal(gotFile.length, FILE_LEN, `CRASH.BIN length ${gotFile.length} != ${FILE_LEN}`);
    assert.deepEqual(gotFile, expectedFile, 'CRASH.BIN bytes must match slots 0 & 2 with slot 1 zeroed');
    assert.equal(cardGet(card, 'EM10MOD/CADLOG.TXT', path.join(TMP, 'cadlog.txt')), true, 'CADLOG.TXT must still be written');
    console.log(`[PASS] C2-2 flush: EM10MOD/CRASH.BIN written (${FILE_LEN} B, slots 0+2 valid, slot 1 zeroed), RAM marks cleared, CADLOG intact`);
  }

  // C2-3: Incomplete BRSH record is also flushed and cleared
  {
    const card = makeCard('c2_busy', { withLooks: true, withDebug: false });
    const s = await openSession({ model: 'E140', patch: [EDITS_V2], card, say: () => {} });
    try {
      assert.equal(s.step('wait:600').ok, true);
      firstAppEvent(s);
      const rec = Buffer.alloc(FILE_LEN, 0x99);
      MAGIC_BUSY.copy(rec, SLOT); // CPU1 busy slot
      rec.writeUInt32LE(0x11223344, SLOT + 0x20);
      assert.equal(s.input({ type: 'debug', op: 'write', addr: R, hex: rec.toString('hex') }).debug?.ok, true);
      const pAddr = readPAddr(s);
      assert.equal(s.input({ type: 'debug', op: 'write', addr: pAddr + 28, hex: '000000' }).debug?.ok, true);
      assert.equal(s.step('s1').ok, true);
      assert.equal(s.step('wait:300').ok, true);
      const rAfter = Buffer.from(s.input({ type: 'debug', op: 'read', addr: R, size: FILE_LEN }).debug.hex, 'hex');
      assert.equal(rAfter.readUInt32LE(SLOT), 0, 'BRSH RAM mark must be cleared');
      assert.equal(s.close().ok, true);
    } finally { try { s.close(); } catch {} }
    const busyOut = path.join(TMP, 'CRASH_busy.bin');
    assert.equal(cardGet(card, 'EM10MOD/CRASH.BIN', busyOut), true, 'BRSH record must be flushed');
    const b = fs.readFileSync(busyOut);
    assert.deepEqual(b.subarray(SLOT, SLOT + 4), MAGIC_BUSY);
    assert.deepEqual(b.subarray(0, SLOT), Buffer.alloc(SLOT, 0));
    console.log('[PASS] C2-3 BRSH incomplete record: flushed to CRASH.BIN and RAM mark cleared');
  }

  // C2-4: Card without EM10MOD/LOOKS.BIN -> no CRASH.BIN written and RAM marks preserved
  {
    const card = makeCard('c2_nolooks', { withLooks: false, withDebug: false });
    const s = await openSession({ model: 'E140', patch: [EDITS_V2], card, say: () => {} });
    try {
      const rec = Buffer.alloc(FILE_LEN, 0x99);
      MAGIC_OK.copy(rec, 0);
      assert.equal(s.input({ type: 'debug', op: 'write', addr: R, hex: rec.toString('hex') }).debug?.ok, true);
      for (const t of ['wait:800', 's1', 'wait:200']) assert.equal(s.step(t).ok, true);
      const rAfter = Buffer.from(s.input({ type: 'debug', op: 'read', addr: R, size: 4 }).debug.hex, 'hex');
      assert.deepEqual(rAfter, MAGIC_OK, 'RAM mark must be preserved when LOOKS.BIN/EM10MOD absent');
      assert.equal(s.close().ok, true);
    } finally { try { s.close(); } catch {} }
    assert.equal(cardGet(card, 'EM10MOD/CRASH.BIN', path.join(TMP, 'nolooks.bin')), false);
    console.log('[PASS] C2-4 no EM10MOD/LOOKS.BIN: no write, RAM marks preserved');
  }

  // C2-5: boot-loop guard. State left by a crash/hang INSIDE the write: guard set + a fresh record from the NMI.
  // Next boot must clear the guard and all marks and write nothing (emulator-only: the crash is simulated by the state).
  {
    const card = makeCard('c2_guard', { withLooks: true, withDebug: true });
    const s = await openSession({ model: 'E140', patch: [EDITS_V2], card, say: () => {} });
    try {
      assert.equal(s.step('wait:600').ok, true);
      firstAppEvent(s);
      const rec = Buffer.alloc(FILE_LEN, 0x99);
      MAGIC_OK.copy(rec, 0);
      MAGIC_BUSY.copy(rec, 2 * SLOT);
      assert.equal(s.input({ type: 'debug', op: 'write', addr: R, hex: rec.toString('hex') + u32le(GUARD_MAGIC) }).debug?.ok, true);
      const pAddr = readPAddr(s);
      assert.equal(s.input({ type: 'debug', op: 'write', addr: pAddr + 28, hex: '000000' }).debug?.ok, true);
      for (const t of ['s1', 'wait:400', 's2', 'wait:400']) assert.equal(s.step(t).ok, true, `c2_guard ${t}`);
      const after = Buffer.from(s.input({ type: 'debug', op: 'read', addr: R, size: FILE_LEN + 4 }).debug.hex, 'hex');
      assert.equal(after.readUInt32LE(FILE_LEN), 0, 'guard must be cleared');
      for (let c = 0; c < NCPU; c++) assert.equal(after.readUInt32LE(c * SLOT), 0, `slot ${c} mark must be cleared`);
      const pHdr = Buffer.from(s.input({ type: 'debug', op: 'read', addr: pAddr, size: 32 }).debug.hex, 'hex');
      assert.equal(pHdr[30], 1, 'P_CRASH_DONE == 1');
      assert.equal(pHdr[28], 1, 'P_LGON == 1 (DEBUG.TXT still processed)');
      assert.equal(s.close().ok, true);
    } finally { try { s.close(); } catch {} }
    assert.equal(cardGet(card, 'EM10MOD/CRASH.BIN', path.join(TMP, 'guard.bin')), false, 'guard set: no CRASH.BIN may be written');
    console.log('[PASS] C2-5 boot-loop guard: guard set -> marks + guard cleared, no CRASH.BIN, CADLOG still ran');
  }

  // C2-6 decoder: planned watchdog reboot labelling (item 4), on the real CRASH.BIN from C2-2 with patched cause/PC.
  {
    const r = spawnSync('python3', ['-c', `
import sys, struct
sys.path.insert(0, 'port/scripts')
import e140_crash as c
data = bytearray(open(${JSON.stringify(crashOut)}, 'rb').read())
def patch(nmi, pc, later=0, lnmi=0, lpc=0):
    d = bytearray(data); s = d[0:c.SLOT]
    struct.pack_into('<I', s, c.O_NMI, nmi)
    struct.pack_into('<I', s, c.O_FRAMES + 12, pc)
    struct.pack_into('<III', s, c.O_LATER, later, lnmi, 0); struct.pack_into('<I', s, c.O_L_PC, lpc)
    struct.pack_into('<I', s, c.O_SUM, c.checksum(bytes(s)))
    d[0:c.SLOT] = s
    return '\\n'.join(c.decode(bytes(d), c.Where(c.ROOT / 'port/config/e140_atlas.json', None)))
t = patch(2, 0x601e7046)
assert 'PLANNED WATCHDOG REBOOT' in t and 'NOT a crash' in t and 'WARNING' not in t
t = patch(2, 0x601e7046, 1, 4, 0x60200000)
assert 'PLANNED WATCHDOG REBOOT' in t and 'WARNING: a LATER NMI entry' in t
t = patch(2, 0x60200000)
assert 'PLANNED' not in t, 'watchdog at a non-listed PC is a real crash'
t = patch(4, 0x601e7046)
assert 'PLANNED' not in t, 'a fatal error at a spin PC is not planned'
print('ok')
`], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    console.log('[PASS] C2-6 decoder: planned watchdog reboots labelled (not crashes); later non-planned entry warned; other PCs/causes stay crashes');
  }

  // 8. Decoder verification (e140_crash.py)
  {
    const dec = spawnSync('python3', ['port/scripts/e140_crash.py', crashOut, '--spec', EDITS_V2], {
      cwd: ROOT, encoding: 'utf8',
    });
    assert.equal(dec.status, 0, dec.stderr);
    const txt = dec.stdout;
    for (const needle of [
      '9396 B, 2 records',
      '== slot 0: complete, checksum ok',
      '== slot 2: complete, checksum ok',
      '31 REC_IMAGE',
      "= the spec's build (0.5)",
      'cl_nmi+0x20',
      'OURS: edit',
      'rec_history_add+0x0',
      'effect_key_map+0x0',
      'CPU0 capture ring:',
      'CPU2 capture ring:',
      "magic b'E14P'",
      'sd_state 1 (loaded)',
      'apply_count 17',
    ]) {
      assert.ok(txt.includes(needle), `decoder output missing ${JSON.stringify(needle)}:\n${txt}`);
    }

    // Check damaged checksum & busy decoding
    const dmg = Buffer.from(expectedFile);
    dmg[O_INFO + 4] ^= 1;
    MAGIC_BUSY.copy(dmg, SLOT);
    const dmgPath = path.join(TMP, 'CRASH_dmg.bin');
    fs.writeFileSync(dmgPath, dmg);
    const dec2 = spawnSync('python3', ['port/scripts/e140_crash.py', dmgPath, '--spec', EDITS_V2], {
      cwd: ROOT, encoding: 'utf8',
    });
    assert.equal(dec2.status, 0, dec2.stderr);
    assert.ok(dec2.stdout.includes('CHECKSUM MISMATCH'), 'damaged checksum not flagged');
    assert.ok(dec2.stdout.includes('INCOMPLETE:'), 'BRSH busy slot not flagged');

    // Verify e140_crash.py TASKS match stock 0x100 static task tables entry-for-entry
    const tchk = spawnSync('python3', ['-c', `
import sys, struct
sys.path.insert(0, 'port/scripts')
import build_em10iv as b, e140_crash as c
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
dec = bk[0x100]['dec']; base = 0x60020020
ptrs = struct.unpack_from('<3I', dec, 0x6002e064 - base)
for cpu, ptr in enumerate(ptrs):
    off = ptr - base
    got = {}
    while True:
        name = dec[off:off+24].split(b'\\x00', 1)[0].decode('ascii')
        tid = struct.unpack_from('<H', dec, off + 24)[0]
        if tid == 0: break
        got[tid] = name
        off += 26
    assert got == c.TASKS[cpu], (cpu, set(got.items()) ^ set(c.TASKS[cpu].items()))
print(f'TASKS verified: CPU0={len(c.TASKS[0])}, CPU1={len(c.TASKS[1])}, CPU2={len(c.TASKS[2])}')
`], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(tchk.status, 0, tchk.stdout + tchk.stderr);
    console.log(`[PASS] 8. Decoder e140_crash.py: full C1+C2 dump, --spec symbolization, damaged/busy, ${tchk.stdout.trim()}`);
  }
}

// Config scope (item 3): the NMI hook span is allowed only in builds that include feature_crash_log.
function testConfigScope() {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
dec = bk[0x100]['dec']; base = int(cfg['stock']['main_base'], 16)
site = 0x60059aab
old = dec[site - base:site - base + 34]
assert old.hex() == ${JSON.stringify(SITE_OLD_HEX)}
bad = {'kind': '0x100', 'addr': hex(site), 'expect': old.hex(), 'new': ('ff' * 34), 'why': 'negative'}
assert (site, site + 34) in b.cfg_allow_sites(cfg, ['feature_crash_log']), 'crash-log build must allow the NMI span'
assert (site, site + 34) not in b.cfg_allow_sites(cfg), 'plain build must not allow the NMI span'
assert (site, site + 34) not in b.cfg_allow_sites(cfg, ['feature_caduceus', 'feature_sd_loader'])
# audit with the plain allowlist refuses the edit; with feature_crash_log it passes the policy check
try:
    b.audit_edits_against_tails(cfg, dec, [bad], b.cfg_allow_sites(cfg, ['feature_sd_loader']))
    raise SystemExit('FAIL: NMI edit accepted in a build without feature_crash_log')
except RuntimeError as e:
    assert 'SECTION-TAIL POLICY VIOLATION' in str(e), e
b.audit_edits_against_tails(cfg, dec, [bad], b.cfg_allow_sites(cfg, ['feature_crash_log']))
# and the old Sec 0 padding is not allowed anywhere
pad = dec[0x600cb320 - base:0x600cb320 - base + 27]
assert set(pad) == {0xff}
bad2 = {'kind': '0x100', 'addr': '0x600cb320', 'expect': pad.hex(), 'new': '00' * 27, 'why': 'negative'}
for mods in ([], ['feature_crash_log']):
    try:
        b.audit_edits_against_tails(cfg, dec, [bad2], b.cfg_allow_sites(cfg, mods))
        raise SystemExit('FAIL: Sec 0 padding edit accepted with ' + repr(mods))
    except RuntimeError as e:
        assert 'SECTION-TAIL POLICY VIOLATION' in str(e), e
# v2 cl_nmi stays at its fixed, reserved Sec 1 tail address: any overlapping edit is refused at build time
import json
spec = json.load(open(${JSON.stringify(EDITS_V2)}))
c1 = int(spec['crash_log']['c1']['addr'], 16)
assert c1 == 0x60210080, hex(c1)
sec6 = int(cfg['hooks']['sec6_end_imm']['ext_end'], 16)
allow = b.cfg_allow_sites(cfg, spec['modules']) | b.probe_allow_ranges(spec['modules'])
ee = list(spec['edits'])
ov = {'kind': '0x100', 'addr': hex(c1 + 0x10), 'expect': 'ff' * 4, 'new': '00' * 4, 'why': 'negative overlap with cl_nmi'}
try:
    b.audit_edits_against_tails(cfg, dec, ee + [ov], allow | {(c1 + 0x10, c1 + 0x14)}, sec6_ext_end=sec6)
    raise SystemExit('FAIL: edit overlapping cl_nmi accepted')
except RuntimeError as e:
    assert 'overlap' in str(e).lower() or 'expect' in str(e).lower(), e
print('ok')
`], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  console.log('[PASS] 9. config scope: NMI span allowed only with feature_crash_log; edit refused without it; Sec 0 padding 0x600cb320 refused in every build');
}

try {
  testConfigScope();
  await testRamWriteProbe();
  await testC0C1(EDITS_V2, 'v2 (Sec 1 tail C1)', 'v2');
  await testC0C1(EDITS_LEG, 'legacy (Sec 6 ext C1)', 'legacy');
  await testC2AndDecoder();
  console.log('verify_crash_log_emu: ALL PASS');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
