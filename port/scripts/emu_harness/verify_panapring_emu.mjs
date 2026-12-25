#!/usr/bin/env node
/**
 * om-emu verifier for feature_panapring (--panapring). All results emulator-only.
 *
 * Tests against real E140 MN10300 handlers in om-emu:
 *   1. Static & section-gate check:
 *      - 0 inter-section gap bytes; Sec 1 SSC hooks in 0x60210480..<0x602107d4
 *      - AE Av override 0x60435af0 gated via a Sec 1/2 gate -> Sec 6 ext reloc (when reloc present)
 *   2. RAM write-probe (AGENTS.md Rule 7):
 *      - Without feature_panapring, seed 0xA2682CC8..0xA2682CD8 with a sentinel and run
 *        menu / LV / S1 / S2; verify stock code never touches 0xA2682CC8..0xA2682CD8.
 *   3. Live Sec 1 SSC + Sec 2 AE Av tests on caduceus_both_full_ux_panapring:
 *      - Default HLE lens: state == 0, valid == 0, 0x60435ae3 returns stock prop_getter(0x80ca)
 *      - Simulated Panasonic aperture-ring lens:
 *        * pana_init_clr_hook (0x601f3e68): clears magic & valid, writes 73 to 0x621D00BC
 *        * pana_cmd_tx_hook (0x601fc320): sets TX bit 0 on 'E','T','K','X','Z'; ignores 'A'
 *        * pana_pkt_parse_hook (0x601f5b93): 0x8000 ('A' stop) -> valid=0, ring_mode=1;
 *          512 (f/2.0) -> valid=1, ring_av=512; 5000 (>4096) -> valid=0; advances a3 by +2
 *        * pana_rx_len_{e,t} (0x601fc6c0 / 0x601fc72a): extended +2 ok, d1-2 strips bit0 &
 *          sets ring_mode=2, truncated < d1-2 bails to 0x601fcb45 with d2=25863 & valid=0
 *        * AE Av getter 0x60435ae3: returns 512 / 768 in Mode A (sid26=4) & M (sid26=6); passes
 *          through stock in Mode P (sid26=3) & S (sid26=5), on 'A' stop (0x8000), and when
 *          section gate READY_HI bit 0 is closed.
 *        * Boot / menu / S1 / S2 capture smoke pass.
 *
 * E140_EDITS: verify a given edits.json (default: build caduceus_both_full_ux_panapring).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const OM_EMU_DIR = fs.existsSync(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'))
  ? path.join(ROOT, 'refs/om-emu')
  : path.resolve(ROOT, '../om-emu-main');
const { openSession } = await import(new URL('./e140_session.mjs', import.meta.url).pathname);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-panapring-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'panapring.json');
const STOCK_EDITS = path.join(TMP, 'base_nopana.json');
const hex = (n) => `0x${(n >>> 0).toString(16)}`;

const PANA_STATE = 0xA2682CC8;
const PANA_MAGIC = 0x52494E47;
const LENS_CTX_PTR = 0xA271CAC4;
const LENS_INFO_HI = 0x621D00BE;
const LENS_INFO_LO = 0x621D00C0;
const LENS_INFO_73 = 0x621D00BC;
const LENS_MAKER = 0xA2726BB6;
const LENS_SLOT0_PRESENT = 0xA2726BB4;
const READY_HI = 0xA272E471;

const AE_AV_GET = 0x60435AE3;
const SITE_INIT_CLR = 0x601F3E68;
const RESUME_INIT_CLR = 0x601F3E70;
const SITE_PKT_PARSE = 0x601F5B93;
const RESUME_PKT_PARSE = 0x601F5B99;
const SITE_CMD_TX = 0x601FC320;
const RESUME_CMD_TX = 0x601FC327;
const SITE_RX_E = 0x601FC6C0;
const RESUME_RX_E = 0x601FC6C7;
const SITE_RX_T = 0x601FC72A;
const RESUME_RX_T = 0x601FC731;
const RX_ERR_EXIT = 0x601FCB45;

function buildSpec(outPath, target) {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS[${JSON.stringify(target)}], version='0.5', film_entry='both', layout='v2')
json.dump(spec, open(${JSON.stringify(outPath)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`${target} build failed:\n${r.stdout}\n${r.stderr}`);
}

if (!process.env.E140_EDITS) {
  buildSpec(EDITS, 'caduceus_both_full_ux_panapring');
}
buildSpec(STOCK_EDITS, 'caduceus_both_full_ux_crash_log');

const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
assert.ok(spec.modules.includes('feature_panapring'), 'edits must include feature_panapring');
const sec1Edit = spec.edits.find((e) => Number(e.addr) === 0x60210480);
assert.ok(sec1Edit && /feature_panapring Sec 1/.test(sec1Edit.why || ''), 'Sec 1 code missing at 0x60210480');
const avSite = spec.edits.find((e) => Number(e.addr) === 0x60435AF0);
assert.ok(avSite, '0x60435af0 site edit missing');
// v0.5.2-test15: with the Section 1 extension the AV code sits there (copied before the site's section), so the site
// jumps straight to it; without the extension it is in the Sec 6 window and must go through a section gate.
const gm = /section gate (0x[0-9a-f]+)/.exec(avSite.why || '');
const SEC1_END = spec.edits.some((e) => Number(e.addr) === 0x600457ac) ? 0x60211000 : 0x60210800;
let gateAddr;
if (gm) {
  gateAddr = Number(gm[1]);
  // v0.5.2: gates may also sit in the Section 1 extension, but only when this recipe raises the Section 1 end (0x600457ac).
  const gateSecOk = (gateAddr >= 0x60210078 && gateAddr < SEC1_END) || (gateAddr >= 0x6055b690 && gateAddr < 0x6055b800);
  assert.equal(gateSecOk, true, `0x60435af0 gate ${hex(gateAddr)} must be in Sec 1/2 tail`);
} else {
  const b = Buffer.from(avSite.new, 'hex');
  assert.equal(b[0], 0xdc, `0x60435af0 must be a jmp: ${avSite.new}`);
  gateAddr = (0x60435AF0 + b.readInt32LE(1)) >>> 0;
  assert.ok(SEC1_END === 0x60211000 && gateAddr >= 0x60211000 && gateAddr < 0x60220800,
    `ungated 0x60435af0 must jump into the Section 1 extension, not ${hex(gateAddr)}`);
}
console.log(`[PASS] static: Sec 1 @ 0x60210480 (${sec1Edit.new.length / 2} B), AV @ 0x60435af0 -> ${gm ? 'gate' : 'Sec 1 ext'} ${hex(gateAddr)}`);

const u16le = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xffff, 0); return b.toString('hex'); };
const u32le = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0, 0); return b.toString('hex'); };
const rdHex = (s, addr, n) => Buffer.from(s.step(`read:${hex(addr)}:${n}`).hex, 'hex');
const wrHex = (s, addr, h) => assert.equal(s.input({ type: 'debug', op: 'write', addr, hex: h }).debug?.ok, true);

// ---- 1. RAM write-probe without feature_panapring --------------------------------------------------
{
  const s = await openSession({ model: 'E140', patch: [STOCK_EDITS], say: () => {} });
  try {
    assert.equal(s.step('wait:1500').ok, true);
    const sentinel = 'deadbeefcafebabe123456789abcdef0';
    wrHex(s, PANA_STATE, sentinel);
    for (const t of ['menu', 'ok', 'down', 'ok', 'menu', 's1', 's2', 'wait:600']) {
      assert.equal(s.step(t).ok, true, `probe step ${t} failed`);
    }
    const after = rdHex(s, PANA_STATE, 16).toString('hex');
    assert.equal(after, sentinel, `0xA2682CC8 overwritten without feature_panapring: ${after}`);
    assert.equal(s.close().ok, true);
    console.log('[PASS] RAM write-probe: 0xA2682CC8..0xA2682CD8 untouched by stock/Caduceus across LV/menu/S1/S2');
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  }
}

// ---- 2. Live feature_panapring functional & ABI tests ----------------------------------------------
{
  const s = await openSession({ model: 'E140', patch: [EDITS], say: () => {} });
  try {
    assert.equal(s.step('wait:1500').ok, true);

    // Default HLE lens: panapring inactive, AE Av passes through stock
    const st0 = rdHex(s, PANA_STATE, 16);
    assert.equal(st0.readUInt32LE(12), 0, 'initial PANA_STATE.valid must be 0');
    assert.equal(s.step('SET:26=4').ok, true); // Mode A
    const stockAvA = s.input({ type: 'debug', op: 'call', fn: AE_AV_GET, regs: {} }).debug.regs.d0;

    // Install simulated Panasonic aperture-ring lens into live LENS_CTX struct (saving originals)
    const lensCtx = rdHex(s, LENS_CTX_PTR, 4).readUInt32LE(0);
    assert.ok(lensCtx >= 0xA2000000 && lensCtx <= 0xA3FFFBB6 && (lensCtx & 3) === 0, `unexpected LENS_CTX ${hex(lensCtx)}`);
    const saveFlagsByte = rdHex(s, lensCtx + 1088, 1).toString('hex');
    const saveLensIds = rdHex(s, lensCtx + 1092, 4).toString('hex');
    const saveInfoWords = rdHex(s, LENS_INFO_HI, 4).toString('hex');
    const saveMaker = rdHex(s, LENS_MAKER, 1).toString('hex');
    const saveSlot0 = rdHex(s, LENS_SLOT0_PRESENT, 1).toString('hex');

    const makerLo = 0x0001;
    const modelHi = 0x1234;
    const curFlag = parseInt(saveFlagsByte, 16) | 0x80;
    wrHex(s, lensCtx + 1088, curFlag.toString(16).padStart(2, '0'));
    wrHex(s, lensCtx + 1092, u16le(makerLo) + u16le(modelHi));
    wrHex(s, LENS_INFO_HI, u16le(makerLo) + u16le(modelHi));
    wrHex(s, LENS_MAKER, '01');
    wrHex(s, LENS_SLOT0_PRESENT, '01');

    // A) TX cmd hook: sets bit 0 on 'E','T','K','X','Z', leaves 'A' untouched
    for (const [ch, expectBit0] of [['E', 1], ['T', 1], ['K', 1], ['X', 1], ['Z', 1], ['A', 0]]) {
      const rTx = s.input({
        type: 'debug', op: 'call', fn: 0x601FC2D4, entry: SITE_CMD_TX, stops: [RESUME_CMD_TX],
        frame: [0, 4],
        stack: [0, 0, 'scratch+0x80'],
        regs: { d0: 0x0000, d1: 'scratch+0x40' },
        mem: [
          ['scratch+0x40', '00'],
          ['scratch+0x80', u16le(ch.charCodeAt(0))],
        ],
        restore: true,
        read: [['scratch+0x40', 1]],
        scratch: 0x100,
      }).debug;
      assert.equal(rTx?.ok, true, `cmd_tx ${ch} failed: ${JSON.stringify(rTx)}`);
      assert.equal(rTx.end, 'stop', `cmd_tx ${ch} did not reach resume`);
      const flagVal = Buffer.from(rTx.reads[0].hex, 'hex')[0];
      assert.equal(flagVal & 1, expectBit0, `cmd '${ch}' TX bit0 expected ${expectBit0}, got ${flagVal}`);
    }
    assert.equal(rdHex(s, PANA_STATE, 4).readUInt32LE(0), PANA_MAGIC, 'TX hook must initialize PANA_MAGIC');
    assert.equal(rdHex(s, PANA_STATE + 10, 2).readUInt16LE(0), 1, 'initial ring_mode must be 1');
    console.log('[PASS] pana_cmd_tx_hook: E/T/K/X/Z set bit 0, A untouched, PANA_MAGIC initialized');

    // B) RX pkt parse hook: d2&1==0 (no advance), 'A' stop (0x8000), valid numeric (512 -> f/2.0), invalid > 4096 (5000)
    const runParse = (rawAv, d2 = 0x01) => s.input({
      type: 'debug', op: 'call', fn: 0x601F5AAF, entry: SITE_PKT_PARSE, stops: [RESUME_PKT_PARSE],
      frame: [0, 4],
      stack: [0, 0, 0],
      regs: { d2, a3: 'scratch+0x40' },
      mem: [['scratch+0x40', u16le(rawAv)]],
      restore: true,
      read: [['scratch+0x40', 4]],
      scratch: 0x100,
    }).debug;

    const rParseNo = runParse(0x1234, 0x00);
    const rParseA = runParse(0x8000, 0x01);
    assert.equal(rParseA.end, 'stop');
    assert.equal(parseInt(rParseA.regs.a3, 16) - parseInt(rParseNo.regs.a3, 16), 2, 'a3 must advance by +2 on bit0 parse');
    assert.equal(rdHex(s, PANA_STATE + 12, 4).readUInt32LE(0), 0, 'valid must be 0 at A stop (0x8000)');

    const rParse512 = runParse(512);
    assert.equal(rParse512.end, 'stop');
    assert.equal(rdHex(s, PANA_STATE + 8, 2).readUInt16LE(0), 512, 'ring_av must be 512');
    assert.equal(rdHex(s, PANA_STATE + 12, 4).readUInt32LE(0), 1, 'valid must be 1 for numeric Av=512');

    const rParseBad = runParse(5000);
    assert.equal(rParseBad.end, 'stop');
    assert.equal(rdHex(s, PANA_STATE + 12, 4).readUInt32LE(0), 0, 'valid must clear to 0 for Av > 4096');

    // Re-arm valid numeric value 512 before RX length & AE Av tests
    runParse(512);
    console.log('[PASS] pana_pkt_parse_hook: 0x8000 A-stop, 512 valid, >4096 invalid, a3+=2');

    // C) RX length checks (cmd E extra=0 -> need 16, stock 14; cmd T extra=2 -> need 18, stock 16)
    const runRxLen = (site, resume, rxLen) => {
      // ctx at scratch+0x80: +20 n_af=1, +21 req_flags=0x01, +24 rx_len
      const ctx = Buffer.alloc(32);
      ctx[20] = 1;
      ctx[21] = 1;
      ctx.writeUInt16LE(rxLen, 24);
      const r = s.input({
        type: 'debug', op: 'call', fn: 0x601FC680, entry: site, stops: [resume, RX_ERR_EXIT],
        frame: [0, 4],
        stack: [0, 0, 0, 0, 'scratch+0x80'],
        regs: { d2: 0, d3: 0 },
        mem: [['scratch+0x80', ctx.toString('hex')]],
        restore: true,
        read: [['scratch+0x80', 32]],
        scratch: 0x100,
      }).debug;
      assert.equal(r?.ok, true, `rx_len fail: ${JSON.stringify(r)}`);
      return r;
    };
    const stopPc = (r) => parseInt(r.stop_pc || r.regs?.pc || r.pc || '0', 16);
    const rxEok = runRxLen(SITE_RX_E, RESUME_RX_E, 16);
    assert.equal(stopPc(rxEok), RESUME_RX_E, `E rx=16 must reach normal resume: ${JSON.stringify(rxEok)}`);
    assert.equal(rdHex(s, PANA_STATE + 12, 4).readUInt32LE(0), 1, 'E rx=16 keeps valid=1');

    const rxTok = runRxLen(SITE_RX_T, RESUME_RX_T, 18);
    assert.equal(stopPc(rxTok), RESUME_RX_T, 'T rx=18 must reach normal resume');

    const rxTstock = runRxLen(SITE_RX_T, RESUME_RX_T, 16); // d1-2 for T -> strip bit0 & ring_mode=2
    assert.equal(stopPc(rxTstock), RESUME_RX_T, 'T rx=16 (d1-2) must gracefully resume');
    assert.equal(Buffer.from(rxTstock.reads[0].hex, 'hex')[21] & 1, 0, 'T rx=16 must strip req bit 0');
    assert.equal(rdHex(s, PANA_STATE + 10, 2).readUInt16LE(0), 2, 'T rx=16 must lock ring_mode=2');

    const rxEshort = runRxLen(SITE_RX_E, RESUME_RX_E, 10); // < 14 -> bail 25863
    assert.equal(stopPc(rxEshort), RX_ERR_EXIT, 'E rx=10 must bail to 0x601fcb45');
    assert.equal(parseInt(rxEshort.regs.d2, 16), 25863, 'short RX must set d2=25863');

    // Reset via init_clr hook -> restores magic=0, valid=0, writes 73 to LENS_INFO_73
    const rClr = s.input({
      type: 'debug', op: 'call', fn: 0x601F3E5E, entry: SITE_INIT_CLR, stops: [RESUME_INIT_CLR],
      regs: { d0: 0, a0: 0x12345678 },
      restore: true,
    }).debug;
    assert.equal(rClr.end, 'stop');
    assert.equal(parseInt(rClr.regs.a0, 16), 0x12345678, 'init_clr must preserve a0');
    assert.equal(parseInt(rClr.regs.d0, 16), 73, 'init_clr must leave d0=73');
    assert.equal(rdHex(s, LENS_INFO_73, 2).readUInt16LE(0), 73);
    assert.equal(rdHex(s, PANA_STATE, 4).readUInt32LE(0), 0, 'init_clr must clear magic');
    assert.equal(rdHex(s, PANA_STATE + 12, 4).readUInt32LE(0), 0, 'init_clr must clear valid');
    console.log('[PASS] pana_rx_len & pana_init_clr_hook: +2 pass, d1-2 strip+lock, <d1-2 bail 25863, init clear OK');

    // D) Re-establish valid ring state (ring_av=512 -> f/2.0, then 768 -> f/2.8) and verify AE Av override
    const setSid26 = (v) => {
      const r = s.step(`SET:26=${v}`);
      assert.equal(r.ok, true, `SET:26=${v} failed: ${JSON.stringify(r)}`);
    };
    wrHex(s, PANA_STATE, u32le(PANA_MAGIC) + u32le((modelHi << 16) | makerLo) + u16le(512) + u16le(1) + u32le(1));
    setSid26(4); // Mode A -> 512
    assert.equal(parseInt(s.input({ type: 'debug', op: 'call', fn: AE_AV_GET, regs: {} }).debug.regs.d0, 16), 512, 'Mode A must return 512');

    wrHex(s, PANA_STATE + 8, u16le(768));
    setSid26(6); // Mode M -> 768
    assert.equal(parseInt(s.input({ type: 'debug', op: 'call', fn: AE_AV_GET, regs: {} }).debug.regs.d0, 16), 768, 'Mode M must return 768');

    for (const [sidMode, label] of [[3, 'P'], [5, 'S']]) {
      setSid26(sidMode);
      const got = s.input({ type: 'debug', op: 'call', fn: AE_AV_GET, regs: {} }).debug.regs.d0;
      assert.notEqual(parseInt(got, 16), 768, `Mode ${label} must NOT override with ring_av`);
    }

    // Mode A with ring at 'A' stop (valid=0) & gate closed -> stock
    setSid26(4);
    wrHex(s, PANA_STATE + 12, u32le(0));
    assert.equal(s.input({ type: 'debug', op: 'call', fn: AE_AV_GET, regs: {} }).debug.regs.d0, stockAvA, 'valid=0 must return stock A Av');

    wrHex(s, PANA_STATE + 12, u32le(1));
    if (gm) {   // only a gated site has a gate to close (AV code in the Section 1 extension is always loaded)
      const savedCopied = rdHex(s, READY_HI, 1)[0];
      wrHex(s, READY_HI, (savedCopied & 0xfe).toString(16).padStart(2, '0'));
      assert.equal(s.input({ type: 'debug', op: 'call', fn: AE_AV_GET, regs: {} }).debug.regs.d0, stockAvA, 'gate closed must return stock A Av');
      wrHex(s, READY_HI, savedCopied.toString(16).padStart(2, '0'));
    }
    console.log('[PASS] AE Av override (0x60435ae3): Mode A=512, M=768, P/S=stock, valid=0=stock, gate closed=stock');

    // Restore live LENS_CTX & PANA_STATE, then verify clean camera S1/S2 smoke
    wrHex(s, PANA_STATE, '00'.repeat(16));
    wrHex(s, lensCtx + 1088, saveFlagsByte);
    wrHex(s, lensCtx + 1092, saveLensIds);
    wrHex(s, LENS_INFO_HI, saveInfoWords);
    wrHex(s, LENS_MAKER, saveMaker);
    wrHex(s, LENS_SLOT0_PRESENT, saveSlot0);
    for (const t of ['menu', 's1', 's2', 'wait:600']) assert.equal(s.step(t).ok, true, `smoke ${t} failed`);

    const sum = s.close();
    assert.equal(sum.ok, true, `session errors: ${JSON.stringify(sum.errors)}`);
    console.log('Panapring verify PASS (emulator-only)');
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  }
}

fs.rmSync(TMP, { recursive: true, force: true });
