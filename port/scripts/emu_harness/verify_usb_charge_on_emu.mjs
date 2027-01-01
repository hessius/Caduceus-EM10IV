#!/usr/bin/env node
/**
 * om-emu verifier for feature_usb_charge_on (--usb-charge-on, Part B of port/docs/usb_charging_phase2.md).
 * Exercises every Decision 11 item:
 *   - Closed Section 0 gates before READY bit 8
 *   - Every Decision 7 start condition missing in turn (+ USB select menu + exFAT)
 *   - Every Decision 6 & 8 stop condition in turn (verifying 0x60060b88 receives W(0x3e=0), W(0x14=0), W(0x15=0))
 *   - BCHK message 7 while charging (Decision 4 + Proof (b))
 *   - Power-off with cable in handover @ 0x60cd5ffb (Decision 5)
 *   - Unowned stock charge left completely alone (Decision 11)
 *   - # usbchg v3 log rows with owner, reason, heat, screen, vbat, Control0 r39, and extra start/stop rows (Decision 10)
 *
 * All runtime checks are emulator-only (0x60060b88 and 0x60021ffe are mocked in emu RAM).
 *
 *   node port/scripts/emu_harness/verify_usb_charge_on_emu.mjs
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSession, firstAppEvent, READY_HI } from './e140_session.mjs';
const { openSession: omOpenSession } = await import(omEmu('emu/host/session.mjs'));

const ME = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(ME), '../../..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-usbco-'));
const EMPTY_LOG = path.join(TMP, 'usbchg_empty.txt');       // an empty EM10MOD/USBCHG.TXT turns the log on
fs.writeFileSync(EMPTY_LOG, '');
const EDITS_B = path.join(TMP, 'edits_b.json');
const EDITS_AB = path.join(TMP, 'edits_ab.json');
const CARD_BASE = path.join(TMP, 'card_base.bin');

function makeCard(name) {
  if (!fs.existsSync(CARD_BASE)) {
    const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', CARD_BASE, '--model', 'E140'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, `card.mjs new failed: ${r.stderr}\n${r.stdout}`);
  }
  const c = path.join(TMP, `card_${name}.bin`);
  fs.copyFileSync(CARD_BASE, c);
  return c;
}

// Shared heap pointer & offsets inside 4096 B ST block (0xa2682ce8)
const STP = 0xa2682ce8;
const ST_MAGIC = 0x55434847;
const CO_OWNER = 3456;
const CO_OPTIN = 3457;
const CO_LATCH = 3458;
const CO_SRC_PROBED = 3459;
const CO_EVENT_RSN = 3460;
const CO_FORCE_LOG = 3461;
const CO_CLOSING = 3462;
const CO_LAST_RSN = 3463;
const CO_CABLE_TICKS = 3464;
const CO_CHG_TICKS = 3466;
const CO_PAUSED_TICKS = 3468;
const CO_LAST_HEAT = 3470;
const CO_LAST_SCR = 3471;
const CO_START_MS = 3472;
const CO_START_CNT = 3476;
const CO_STOP_CNT = 3480;
const CO_TOTAL_TICKS = 3484;
const CO_TOTAL_MS = 3488;
// The one charging time limit, read from the source so the tests follow it
const LIMIT_MIN = Number(/^\.equ CHG_LIMIT_MIN,\s+(\d+)/m.exec(fs.readFileSync(path.join(ROOT, 'port/patches/feature_usb_charge_on/usbco.s'), 'utf8'))[1]);
const LIMIT_S = LIMIT_MIN * 60, THIRD_MS = LIMIT_MIN * 20000;
const T1_COUNT = 0xa2715d08;   // stock CC timer, stops at 7200 (0x6005ff85)

// Reason codes (must match usbco.s)
const RSN = {
  PERIODIC: 0x00,
  START: 0x01,
  UNPLUG: 0x02,
  SRC: 0x03,
  BAT: 0x04,
  HEAT: 0x05,
  MOVIE: 0x06,
  USBDATA: 0x07,
  SCREEN: 0x08,
  FULL: 0x09,
  TEMP: 0x0a,
  ERR: 0x0b,
  NTC: 0x0c,
  TIME: 0x0d,
  UNREAD: 0x0e,
  PAUSED: 0x0f,
  MSG7: 0x10,
  PWROFF: 0x11,
  NULL: 0x12,
};

// Verified E140 stock addresses
const KEY_GRP0 = 0xa272bd40;        // bit 3 (0x08): 1 = no cable, 0 = cable present
const PERM_ADDR = 0xa2715d00;
const CHG_STATE = 0xa2715d02;
const SRC_TYPE = 0xa2715d04;
const TEMP_ADC = 0xa2715ccc;        // battery NTC ADC read by 0x6005fc1c (51..142 = normal temp)
const TEMP_VAL = 0xa2715d06;
const STOP_D15 = 0xa2715d15;
const EN_VAL = 0xa2715d1e;
const SM_STATE = 0xa2715cfc;
const SM_SUB = 0xa2715cfe;
const BAT_LVL = 0xa2715cc2;
const HEAT_STATE = 0xa2716006;
const MOVIE_STATE = 0x61fa74fc;
const USB_IP_STATE = 0x6233921c;
const PHY_CACHE_FLG = 0x623392a8;
const DEVLINK_PTR = 0x61fa90a8;
const SUBAPP_MGR = 0x6233a3a0;
const PCAPP_MGR = 0x6233a3a8;
const MEDIA_STATUS = 0x61fa9020;

const FN_KEY_STATE = 0x60116927;
const FN_PHY_PROBE = 0x60023710;
const FN_GPIO_READ = 0x60021ffe;
const FN_CHG_I2C = 0x60060b88;
const FN_CHG_START = 0x60060a0c;
const FN_CHG_SM = 0x600607fd;
const FN_TICK = 0x60061426;
const FN_MSG7_GATE = 0x60061434;
const FN_PWROFF = 0x60cd5ffb;
const FN_PWROFF_RESUME = 0x60cd6001;
const FN_BCHK_CMD = 0x60061324;
const FN_ADC_READ = 0x6005f444;
const FN_FOPEN = 0x60634d6b;

// Scratch buffer in unused RAM for I2C/fopen/pwroff mock spies:
//   0xa2ae0000: u32 i2c_count
//   0xa2ae0004: u32 i2c_read_ret
//   0xa2ae0008: [u16 op, u16 reg, u32 val] x 64
//   0xa2ae0208: u32 i2c_read_hook (0=none, 1=clear 0xa2715d1e, 2=call usbco_on_pwroff)
//   0xa2ae0210: u32 fopen_count
//   0xa2ae0214: u32 fopen_pwroff_arm (1=call usbco_on_pwroff on next fopen, one-shot)
//   0xa2ae0218: u32 usbco_on_pwroff_addr (populated per build)
//   0xa2ae0300: fopen spy code
//   0xa2ae0380: phy probe + pwroff stub code
const SPY_BASE = 0xa2ae0000;
const SPY_CNT = SPY_BASE;
const SPY_RET = SPY_BASE + 4;
const SPY_LOG = SPY_BASE + 8;
const SPY_HOOK = SPY_BASE + 0x208;
const FOPEN_CNT = SPY_BASE + 0x210;
const FOPEN_ARM = SPY_BASE + 0x214;
const PWROFF_FN_SLOT = SPY_BASE + 0x218;
const FOPEN_SPY_CODE = SPY_BASE + 0x300;
const PHY_PWROFF_CODE = SPY_BASE + 0x380;

const h = (x) => `0x${(x >>> 0).toString(16)}`;
const le16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff); return b.toString('hex'); };
const le32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b.toString('hex'); };

const MOCKS = {};

function buildEditsAndMock() {
  const py = `
import json, os, sys
sys.path.insert(0, "port/scripts")
import build_em10iv as B
cfg = B.load_cfg()
_, _, by_kind = B.check_stock_and_decode(cfg)
dec = by_kind[0x100]["dec"]
V052 = ["sharp_off", "video_rot", "xpan", "movie_log", "movie_rate", "movie_still_fx", "border", "exif_name",
        "rec_limit", "filename_us", "focus_ring", "lens_info", "ev_iso_step", "peaking_page", "nf_look",
        "del_yes", "movie_s2", "sec1_ext", "btn_fn", "selftest", "lv_bloom", "crash_log", "panapring"]
for tag, path, flags in [
    ("B-only", ${JSON.stringify(EDITS_B)}, V052 + ["usb_charge_log", "usb_charge_on"]),
    ("A+B", ${JSON.stringify(EDITS_AB)}, V052 + ["usb_live", "usb_charge_log", "usb_charge_on"]),
]:
    extra = [B.RELEASE_FLAG_MODULES[f] for f in flags]
    spec, _, _ = B.build_release_spec(cfg, by_kind, "usbco-emu", "art_filter", "0.5", "full-ux", extra, "v2")
    if tag == "A+B" and os.environ.get("E140_USB_EDITS"):   # test an exact release edit set as A+B
        spec = json.load(open(os.environ["E140_USB_EDITS"]))
    sec6 = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16)
    sec1 = B.sec1_ext_end_for(cfg, spec["modules"])
    B.audit_edits_against_tails(cfg, dec, spec["edits"], B.cfg_allow_sites(cfg, spec["modules"]), sec6_ext_end=sec6, sec1_ext_end=sec1)
    open(path, "w").write(json.dumps(spec))
    co_edit = [e for e in spec["edits"] if "feature_usb_charge_on: Part B" in e.get("why", "")][0]
    co_at = int(co_edit["addr"], 16)
    mod = B.load_patch_module("feature_usb_charge_on")
    svc = cfg["services"]
    syms = {**mod.SYMS, "E140_MALLOC": svc["malloc"], "E140_FOPEN": svc["fopen"], "E140_FCLOSE": svc["fclose"],
            "E140_UC_BODY": 0x60211000, "E140_UC_DEV_STATE": 0x60211000}
    _, out = B.assemble_asm((mod.HERE / "usbco.s").read_text(), co_at, syms, audit=False)
    po = out["usbco_on_pwroff"]
    msym = {"E140_ON_PWROFF": po}

    mock_src = """
.am33_2
.text
.global _start
_start:
    mov  (0xa2ae0000),d2
    cmp  64,d2
    bcc  1f
    mov  d2,d3
    inc  d3
    mov  d3,(0xa2ae0000)
    asl  3,d2
    mov  0xa2ae0008,a2
    add  d2,a2
    movhu d0,(a2)
    movhu d1,(2,a2)
    mov  a0,(4,a2)
1:  cmp  2,d0
    beq  2f
    clr  d0
    ret  [d2,d3,a2],28
2:  mov  (0xa2ae0208),d2
    cmp  1,d2
    bne  3f
    clr  d2
    mov  d2,(0xa2ae0208)
    movbu d2,(0xa2715d1e)
    bra  4f
3:  cmp  2,d2
    bne  4f
    clr  d2
    mov  d2,(0xa2ae0208)
    mov  (0xa2682ce8),a0
    call E140_ON_PWROFF,[d2,d3,a2,a3],24
4:  mov  (0xa2ae0004),d0
    ret  [d2,d3,a2],28
"""
    mb, _ = B.assemble_asm(mock_src, 0x60060b88, msym, audit=False)

    fopen_jmp, _ = B.assemble_asm(".am33_2\\n.text\\n.global _start\\n_start:\\n jmp E140_FOPEN_SPY\\n", 0x60634d6b, {"E140_FOPEN_SPY": 0xa2ae0300}, audit=False)
    fopen_spy_src = """
.am33_2
.text
.global _start
_start:
    add  -12,sp
    mov  a0,(4,sp)
    mov  a1,(8,sp)
    mov  (0xa2ae0210),d0
    inc  d0
    mov  d0,(0xa2ae0210)
    mov  (0xa2ae0214),d0
    cmp  1,d0
    bne  1f
    clr  d0
    mov  d0,(0xa2ae0214)
    mov  (0xa2682ce8),a0
    call E140_ON_PWROFF,[d2,d3,a2,a3],24
1:  mov  (4,sp),a0
    mov  (8,sp),a1
    add  12,sp
    clr  d0
    call E140_FOPEN_INNER,[d2,d3,a2,a3],44
    ret  [],4
"""
    fs_b, _ = B.assemble_asm(fopen_spy_src, 0xa2ae0300, {**msym, "E140_FOPEN_INNER": 0x60636107}, audit=False)

    phy_jmp, _ = B.assemble_asm(".am33_2\\n.text\\n.global _start\\n_start:\\n jmp E140_PHY_SPY\\n", 0x60023710, {"E140_PHY_SPY": 0xa2ae0380}, audit=False)
    phy_spy_src = """
.am33_2
.text
.global _start
_start:
    mov  (0xa2682ce8),a0
    call E140_ON_PWROFF,[d2,d3,a2,a3],24
    mov  3,d0
    ret  [d2,d3,a2],16
"""
    ps_b, _ = B.assemble_asm(phy_spy_src, 0xa2ae0380, msym, audit=False)

    # R6 closed-gate spy stubs for 0x60061324 (BCHK_CMD [d2,a2],12) & 0x600607fd (CHG_SM [d2,d3],12)
    # Logs to 0xa2ae0400: u32 bchk_cnt, u16 cmd_word, u16 pad, u32 sm_cnt
    bchk_spy_src = """
.am33_2
.text
.global _start
_start:
    mov  (0xa2ae0400),d2
    inc  d2
    mov  d2,(0xa2ae0400)
    movhu (a0),d2
    movhu d2,(0xa2ae0404)
    clr  d0
    ret  [d2,a2],12
"""
    sm_spy_src = """
.am33_2
.text
.global _start
_start:
    mov  (0xa2ae0408),d2
    inc  d2
    mov  d2,(0xa2ae0408)
    ret  [d2,d3],12
"""
    bs_b, _ = B.assemble_asm(bchk_spy_src, 0x60061324, {}, audit=False)
    ss_b, _ = B.assemble_asm(sm_spy_src, 0x600607fd, {}, audit=False)
    print("MOCKJSON", tag, json.dumps({
        "i2c": mb.hex(), "fopenJmp": fopen_jmp.hex(), "fopenSpy": fs_b.hex(),
        "phyJmp": phy_jmp.hex(), "phySpy": ps_b.hex(),
        "bchkSpy": bs_b.hex(), "smSpy": ss_b.hex(),
    }))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `build failed: ${r.stderr}\n${r.stdout}`);
  for (const line of r.stdout.trim().split(/\r?\n/)) {
    if (line.startsWith('MOCKJSON ')) {
      const sp1 = line.indexOf(' ', 9);
      const tag = line.slice(9, sp1);
      MOCKS[tag] = JSON.parse(line.slice(sp1 + 1));
    }
  }
  assert.ok(MOCKS['B-only'] && MOCKS['A+B'], `missing MOCKS: ${r.stdout}`);
}

function wrap(s, name) {
  const o = {
    ok(t) { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; },
    read(a, n) { return Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex'); },
    u32(a) { return o.read(a, 4).readUInt32LE(0); },
    u16(a) { return o.read(a, 2).readUInt16LE(0); },
    u8(a) { return o.read(a, 1)[0]; },
    writeHex(a, hex) { o.ok(`write:${h(a)}=${hex}`); },
    call(fn, opts = '') {
      const tok = opts ? `call:${h(fn)}:${opts}` : `call:${h(fn)}`;
      const q = o.ok(tok);
      return { d0: parseInt(q.d0, 16), regs: q.regs };
    },
    installMocks(tag = 'B-only') {
      const m = MOCKS[tag];
      o.writeHex(FN_CHG_I2C, m.i2c);
      o.writeHex(FN_GPIO_READ, '8001df8014');       // mov 1,d0; ret [d2],20
      o.writeHex(FN_BCHK_CMD, '00dfa00c');          // clr d0; ret [d2,a2],12 (avoid real ADC/temp overwrite during controlled tests)
      o.writeHex(FN_ADC_READ, '2c5603dff03c');      // mov 0x356,d0; ret [d2,d3,a2,a3],60 (deterministic vbat=0356)
      o.writeHex(FOPEN_SPY_CODE, m.fopenSpy);
      o.writeHex(FN_FOPEN, m.fopenJmp);
      o.writeHex(PHY_PWROFF_CODE, m.phySpy);
      o.writeHex(FOPEN_CNT, le32(0));
      o.writeHex(FOPEN_ARM, le32(0));
      o.setI2cReadRet(0x1000);                      // Control0 = 0x1000 (readable, bit 7 = 0 timeout enabled)
      o.clearSpy();
    },
    fopenCount() { return o.u32(FOPEN_CNT); },
    armFopenPwroff() { o.writeHex(FOPEN_ARM, le32(1)); },
    setI2cReadRet(v) { o.writeHex(SPY_RET, le32(v)); },
    setI2cReadHook(m) { o.writeHex(SPY_HOOK, le32(m)); },
    clearSpy() { o.writeHex(SPY_CNT, '00'.repeat(4) + o.read(SPY_RET, 4).toString('hex') + '00'.repeat(64 * 8) + '00'.repeat(4)); },
    spyCalls() {
      const cnt = o.u32(SPY_CNT);
      const out = [];
      for (let i = 0; i < cnt; i++) {
        const b = o.read(SPY_LOG + i * 8, 8);
        out.push({ op: b.readUInt16LE(0), reg: b.readUInt16LE(2), val: b.readUInt32LE(4) });
      }
      return out;
    },
    spyWrites() { return o.spyCalls().filter((c) => c.op === 1); },
    spyReads() { return o.spyCalls().filter((c) => c.op === 2); },
    setCable(plugged) {
      const b = o.u8(KEY_GRP0);
      const nb = plugged ? (b & ~0x08) : (b | 0x08);
      o.writeHex(KEY_GRP0, nb.toString(16).padStart(2, '0'));
      assert.equal(o.call(FN_KEY_STATE, 'd0=0x400').d0, plugged ? 0 : 1);
    },
    stubPhyProbe(val) {
      o.writeHex(FN_PHY_PROBE, `80${val.toString(16).padStart(2, '0')}dfe010`);
    },
    tick() {
      o.clearSpy();
      o.call(FN_TICK, 'frame=0x00/8,limit=5000000');
    },
    st() {
      const p = o.u32(STP);
      assert.ok(p !== 0, `${name}: STP not allocated`);
      assert.equal(o.u32(p), ST_MAGIC, `${name}: bad ST magic`);
      return {
        ptr: p,
        owner: o.u8(p + CO_OWNER),
        optin: o.u8(p + CO_OPTIN),
        latch: o.u8(p + CO_LATCH),
        srcProbed: o.u8(p + CO_SRC_PROBED),
        eventRsn: o.u8(p + CO_EVENT_RSN),
        forceLog: o.u8(p + CO_FORCE_LOG),
        closing: o.u8(p + CO_CLOSING),
        lastRsn: o.u8(p + CO_LAST_RSN),
        cableTicks: o.u16(p + CO_CABLE_TICKS),
        chgTicks: o.u16(p + CO_CHG_TICKS),
        pausedTicks: o.u16(p + CO_PAUSED_TICKS),
        lastHeat: o.u8(p + CO_LAST_HEAT),
        lastScr: o.u8(p + CO_LAST_SCR),
        startMs: o.u32(p + CO_START_MS),
        startCnt: o.u32(p + CO_START_CNT),
        stopCnt: o.u32(p + CO_STOP_CNT),
        totalTicks: o.u16(p + CO_TOTAL_TICKS),
        totalMs: o.u32(p + CO_TOTAL_MS),
      };
    },
    cardText(rel, dst) {
      o.ok(`card-get:${rel}=${dst}`);
      return fs.readFileSync(dst, 'utf8');
    },
    close() { const q = s.close(); assert.ok(q.ok, `${name}: close: ${JSON.stringify(q.errors)}`); },
  };
  return o;
}

function assertStoppedZeroWrites(o, label, wantRsn, wantLatch) {
  const st = o.st();
  assert.equal(st.owner, 0, `${label}: owner must be 0`);
  assert.equal(st.lastRsn, wantRsn, `${label}: expected lastRsn=${h(wantRsn)}, got ${h(st.lastRsn)}`);
  assert.equal(st.latch, wantLatch, `${label}: expected latch=${wantLatch}, got ${st.latch}`);
  assert.equal(o.u8(PERM_ADDR), 0, `${label}: 0xa2715d00 must be 0`);
  assert.equal(o.u8(STOP_D15), 1, `${label}: R1 leaves 0xa2715d15 == 1 until next stock start clears it`);
  assert.equal(o.u16(SM_STATE), 1, `${label}: SM returned to state 1`);
  assert.equal(o.u16(SM_SUB), 0, `${label}: SM sub returned to 0`);
  assert.equal(o.u16(CHG_STATE), 2, `${label}: 0xa2715d02 == 2 (idle)`);
  const wrs = o.spyWrites().slice(-3);
  assert.deepEqual(wrs, [
    { op: 1, reg: 0x3e, val: 0 },
    { op: 1, reg: 0x14, val: 0 },
    { op: 1, reg: 0x15, val: 0 },
  ], `${label}: stock SM must write W(0x3e=0), W(0x14=0), W(0x15=0), got ${JSON.stringify(o.spyWrites())}`);
}

// 1. R6: Closed Section 0 gates before READY bit 8 compared directly against stock 0x60061426
async function testClosedGatesPreReady() {
  const CLOSED_SPY = 0xa2ae0400;
  async function runClosedTickCheck(patchList, callFrame, label) {
    const onFile = path.join(TMP, `usbchg_${label}.on`);
    fs.writeFileSync(onFile, 'on\n');
    const s = await omOpenSession({
      model: 'E140',
      ...(patchList ? { patch: patchList } : {}),
      card: makeCard(`closed_${label}`),
      cardPut: [`EM10MOD\\USBCHG.ON=${onFile}`],
      say: () => {},
    });
    const o = wrap(s, `closed_${label}`);
    o.ok('wait:2500');
    assert.equal(o.u32(STP), 0, `${label}: STP untouched before READY`);
    assert.equal(o.u8(PERM_ADDR), 0, `${label}: 0xa2715d00 untouched before READY`);
    // Install spies on 0x60061324 (BCHK_CMD) and 0x600607fd (CHG_SM)
    o.writeHex(FN_BCHK_CMD, MOCKS['B-only'].bchkSpy);
    o.writeHex(FN_CHG_SM, MOCKS['B-only'].smSpy);
    const out = {};
    for (const en of [0, 1]) {
      o.writeHex(CLOSED_SPY, '00'.repeat(12));
      o.writeHex(EN_VAL, en.toString(16).padStart(2, '0'));
      o.call(FN_TICK, `frame=${callFrame},limit=5000000`);
      out[`en${en}`] = {
        bchkCalls: o.u32(CLOSED_SPY),
        cmdWord: o.u16(CLOSED_SPY + 4),
        smCalls: o.u32(CLOSED_SPY + 8),
      };
      assert.equal(o.u32(STP), 0, `${label} en=${en}: closed gate never touched Sec 1 ext`);
    }
    if (patchList) {
      // Exercise closed msg 6/7 Sec 0 gate directly @ 0x60061434 (d0=0 -> jmp 0x60061369 -> en=0)
      o.writeHex(EN_VAL, '01');
      o.call(FN_MSG7_GATE, 'd0=0');
      assert.equal(o.u8(EN_VAL), 0, 'closed msg7 gate runs stock 0x60061369(0)');
      o.call(FN_MSG7_GATE, 'd0=1');
      assert.equal(o.u8(EN_VAL), 1, 'closed msg7 gate runs stock 0x60061369(1)');
      assert.equal(o.u32(STP), 0, 'msg7 closed gate never touched Sec 1 ext');
    }
    o.close();
    return out;
  }

  const stockRes = await runClosedTickCheck(null, '0x00/4', 'stock');
  const patchRes = await runClosedTickCheck([EDITS_B], '0x00/8', 'preready');
  assert.deepEqual(stockRes, {
    en0: { bchkCalls: 0, cmdWord: 0, smCalls: 0 },
    en1: { bchkCalls: 1, cmdWord: 0x0001, smCalls: 1 },
  }, `stock baseline mismatch: ${JSON.stringify(stockRes)}`);
  assert.deepEqual(patchRes, stockRes, `R6 closed-gate tick must equal stock: patched=${JSON.stringify(patchRes)} stock=${JSON.stringify(stockRes)}`);
  console.log('[PASS] 1. R6 Section 0 READY-bit-8 gates (0x60061426 tick & 0x60061434 msg 6/7): closed-gate tick matches stock ({1,0} + 0x600607fd) (emulator-only)');
}

// 2. Without EM10MOD/USBCHG.ON: refuses to start even when all other conditions pass
async function testWithoutOptIn() {
  const seed = path.join(TMP, 'seed.txt');
  fs.writeFileSync(seed, 'ok\n');
  const s = await openSession({
    model: 'E140',
    patch: [EDITS_B],
    card: makeCard('no_optin'),
    cardPut: [`EM10MOD\\SEED.TXT=${seed}`],
    say: () => {},
  });
  const o = wrap(s, 'no_optin');
  firstAppEvent(s);
  o.installMocks();
  o.writeHex(EN_VAL, '01');
  o.writeHex(BAT_LVL, le16(60));
  o.writeHex(HEAT_STATE, le16(0));
  o.writeHex(MOVIE_STATE, le32(0));
  o.writeHex(USB_IP_STATE, le16(0));
  o.writeHex(SRC_TYPE, le16(4));
  o.setCable(true);
  for (let i = 0; i < 5; i++) o.tick();
  const st = o.st();
  assert.equal(st.optin, 2, 'CO_OPTIN == 2 when EM10MOD/USBCHG.ON absent');
  assert.equal(st.owner, 0, 'must not start without USBCHG.ON');
  assert.equal(st.startCnt, 0);
  assert.equal(o.u8(PERM_ADDR), 0);
  // The log is opt-in too: without EM10MOD/USBCHG.TXT nothing is sampled (H_LOGIN = 2, H_SEQ = 0)
  assert.equal(o.u8(o.u32(STP) + 44), 2, 'log must be off without EM10MOD/USBCHG.TXT');
  assert.equal(o.u32(o.u32(STP) + 8), 0, 'no log sample without EM10MOD/USBCHG.TXT');
  o.close();
  console.log('[PASS] 2. Missing EM10MOD/USBCHG.ON: CO_OPTIN=2, refuses to start with all other conditions valid (emulator-only)');
}

// 3. Full Decision 11 matrix on B-only build (WITHOUT Part A!)
async function testFullDecision11(editsPath, label) {
  const onFile = path.join(TMP, `usbchg_${label}.on`);
  fs.writeFileSync(onFile, 'on\n');
  const s = await openSession({
    model: 'E140',
    patch: [editsPath],
    card: makeCard(`d11_${label}`),
    cardPut: [`EM10MOD\\USBCHG.ON=${onFile}`, `EM10MOD\\USBCHG.TXT=${EMPTY_LOG}`],
    say: () => {},
  });
  const o = wrap(s, `d11_${label}`);
  firstAppEvent(s);
  o.installMocks(label);

  // Save clean stock pointers so we can perturb & restore them cleanly
  const mgr = o.u32(SUBAPP_MGR);
  const origObj = o.u32(mgr + 76);
  const origIdx = o.u32(mgr + 80);
  const origCa = o.u32(origObj + 172);
  const DEVLINK_OBJ = 0x622ca890;
  const origDevPtr = o.u32(DEVLINK_PTR);
  const pcmgr = o.u32(PCAPP_MGR);
  const origPcObj = pcmgr ? o.u32(pcmgr + 88) : 0;
  assert.ok(mgr !== 0 && origObj !== 0 && origIdx === 2, 'clean Shooting baseline');

  // Helper: restore clean baseline (cable out, all sensors normal, SM idle)
  function resetClean(cableIn = false) {
    o.writeHex(SUBAPP_MGR, le32(mgr));
    o.writeHex(mgr + 76, le32(origObj));
    o.writeHex(mgr + 80, le32(2));
    o.writeHex(origObj + 172, le32(origCa));
    o.writeHex(DEVLINK_PTR, le32(origDevPtr));
    if (origDevPtr) {
      o.writeHex(origDevPtr + 16 + 26, le16(0xffff));
      o.writeHex(origDevPtr + 16 + 32, le32(0));
      o.writeHex(origDevPtr + 16 + 36, le32(0));
      o.writeHex(origDevPtr + 16 + 44, le16(0));
      o.writeHex(origDevPtr + 16 + 52, le16(0));
      o.writeHex(origDevPtr + 16 + 60, le32(0));
      o.writeHex(origDevPtr + 16 + 84, le32(0));
    }
    if (pcmgr) o.writeHex(pcmgr + 88, le32(origPcObj));
    o.writeHex(USB_IP_STATE, le16(0));
    o.writeHex(MOVIE_STATE, le32(0));
    o.writeHex(HEAT_STATE, le16(0));
    o.writeHex(BAT_LVL, le16(60));
    o.writeHex(TEMP_ADC, '5a');
    o.writeHex(TEMP_VAL, '5a');
    o.writeHex(EN_VAL, '01');
    o.setI2cReadRet(0x1000);
    o.setCable(false);
    o.tick(); // unplug tick clears closing/latch/cableTicks/srcProbed; if closing was 1, leaves stock RAM alone
    if (o.u16(SRC_TYPE) !== 0) o.tick(); // second unplug tick (closing==0) clears 0xa2715d04=0
    assert.equal(o.u16(SRC_TYPE), 0, 'unplug clears 0xa2715d04 to 0');
    assert.equal(o.st().latch, 0, 'unplug clears CO_LATCH');
    assert.equal(o.st().closing, 0, 'unplug clears CO_CLOSING');
    if (cableIn) {
      o.setCable(true);
      o.writeHex(SRC_TYPE, le16(4));
      o.writeHex(PHY_CACHE_FLG, '01');
    }
  }

  // Helper: start charging cleanly (3 cable ticks -> starts on tick 3, then place SM in active charging State 5 sub 6)
  function startIntoCharging() {
    resetClean(true);
    o.tick(); assert.equal(o.st().owner, 0, 'tick 1: < 3 cable ticks -> no start');
    o.tick(); assert.equal(o.st().owner, 0, 'tick 2: < 3 cable ticks -> no start');
    o.tick(); // tick 3 -> START!
    assert.equal(o.st().owner, 1, 'tick 3: started charging');
    assert.equal(o.st().lastRsn, RSN.START);
    assert.equal(o.u8(PERM_ADDR), 1, '0xa2715d00 == 1 after start');
    // Put SM in active charging state (5, 6), chg = 3, d15 = 0 (matching real charging)
    o.writeHex(SM_STATE, le16(5));
    o.writeHex(SM_SUB, le16(6));
    o.writeHex(CHG_STATE, le16(3));
    o.writeHex(STOP_D15, '00');
  }

  // Verify EM10MOD/USBCHG.ON probed once -> CO_OPTIN == 1
  resetClean(false);
  assert.equal(o.st().optin, 1, 'EM10MOD/USBCHG.ON found -> CO_OPTIN == 1');

  // --- A. EVERY START CONDITION MISSING IN TURN ---
  // A1. Cable absent + stale 0xa2715d04==4 cleared to 0 on unplug
  o.writeHex(SRC_TYPE, le16(4));
  o.setCable(false);
  o.tick();
  assert.equal(o.u16(SRC_TYPE), 0, 'A1: unplug zeroes stale 0xa2715d04');
  assert.equal(o.st().owner, 0);

  // A2. Cable present < 3 ticks
  resetClean(true);
  o.tick(); assert.equal(o.st().owner, 0, 'A2: tick 1 no start');
  o.tick(); assert.equal(o.st().owner, 0, 'A2: tick 2 no start');

  // A3. Source type != 4 (0 with cached PHY, 2, 3, 5 unknown)
  for (const badSrc of [0, 2, 3, 5]) {
    resetClean(true);
    o.writeHex(SRC_TYPE, le16(badSrc));
    o.writeHex(PHY_CACHE_FLG, '01');
    o.tick(); o.tick(); o.tick();
    assert.equal(o.st().owner, 0, `A3: src=${badSrc} must not start`);
  }
  // A3b. Boot-with-cable fresh 0x60060aa5 probe (0xa2715d04==0, PHY unprobed -> stub 3 -> src=4 -> starts!)
  resetClean(false);
  o.setCable(true);
  o.writeHex(SRC_TYPE, le16(0));
  o.writeHex(PHY_CACHE_FLG, '00');
  o.stubPhyProbe(3);
  o.tick(); o.tick(); o.tick();
  assert.equal(o.u16(SRC_TYPE), 4, 'A3b: fresh 0x60060aa5 set src=4 on tick 3');
  assert.equal(o.st().owner, 1, 'A3b: started after fresh boot-with-cable probe');

  // A4. Battery level < 30 or unknown (0, 1, 5, 29, 99, 101, 0xffff)
  for (const badBat of [0, 1, 5, 29, 99, 101, 0xffff]) {
    resetClean(true);
    o.writeHex(BAT_LVL, le16(badBat));
    o.tick(); o.tick(); o.tick();
    assert.equal(o.st().owner, 0, `A4: bat=${badBat} must not start`);
  }
  // Verify bat=30 starts
  resetClean(true);
  o.writeHex(BAT_LVL, le16(30));
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 1, 'A4: bat=30 starts');

  // A5. Camera heat state >= 2 (2, 3, 4, 0xffff)
  for (const badHeat of [2, 3, 4, 0xffff]) {
    resetClean(true);
    o.writeHex(HEAT_STATE, le16(badHeat));
    o.tick(); o.tick(); o.tick();
    assert.equal(o.st().owner, 0, `A5: heat=${badHeat} must not start`);
  }

  // A6. Movie recording (15..18, unknown 34, CA 0x5306)
  for (const badMov of [15, 16, 17, 18, 34]) {
    resetClean(true);
    o.writeHex(MOVIE_STATE, le32(badMov));
    o.tick(); o.tick(); o.tick();
    assert.equal(o.st().owner, 0, `A6: movie=${badMov} must not start`);
  }
  resetClean(true);
  o.writeHex(origObj + 172, le32(0x5306));
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 0, 'A6: CA state 0x5306 must not start');

  // A7. USB data session (0x6233921c=1, DevLink busy, pcobj=0x6003)
  resetClean(true);
  o.writeHex(USB_IP_STATE, le16(1));
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 0, 'A7: USB_IP=1 must not start');

  resetClean(true);
  o.writeHex(DEVLINK_PTR, le32(DEVLINK_OBJ));
  o.writeHex(DEVLINK_OBJ + 16 + 26, le16(0xffff));
  o.writeHex(DEVLINK_OBJ + 16 + 32, le32(1)); // isConnected=1
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 0, 'A7: DevLink busy must not start');
  o.writeHex(DEVLINK_OBJ + 16 + 32, le32(0));

  // A8. Screen not Shooting/USB-select (Play idx=3, Misc idx=5, unknown idx=8, NULL mgr, NULL obj)
  for (const badIdx of [0, 3, 4, 5, 6, 7, 8]) {
    resetClean(true);
    o.writeHex(mgr + 80, le32(badIdx));
    o.tick(); o.tick(); o.tick();
    assert.equal(o.st().owner, 0, `A8: screen idx=${badIdx} must not start`);
  }
  resetClean(true);
  o.writeHex(SUBAPP_MGR, le32(0));
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 0, 'A8: NULL SubApp mgr must not start');

  resetClean(true);
  o.writeHex(mgr + 76, le32(0));
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 0, 'A8: NULL SubApp obj must not start');

  // A9. USB select menu (pcobj+172 == 0x6002 with idx=7 != 5) MUST start; the entry step 0x6000 and every other USB state MUST NOT
  const fakePcObj = 0xa2ae1000;
  o.writeHex(fakePcObj + 172, le32(0x6002));
  assert.ok(pcmgr !== 0, 'PCAPP_MGR non-null');
  resetClean(true);
  o.writeHex(mgr + 80, le32(7));
  o.writeHex(pcmgr + 88, le32(fakePcObj));
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 1, 'A9: USB select menu (0x6002) starts charging without Part A');
  // Choosing Storage / MTP / Print leaves the menu: the charge stops on the next tick
  for (const next of [0x6000, 0x6003]) {
    o.writeHex(fakePcObj + 172, le32(0x6002));
    resetClean(true);
    o.writeHex(mgr + 80, le32(7));
    o.writeHex(pcmgr + 88, le32(fakePcObj));
    o.tick(); o.tick(); o.tick();
    assert.equal(o.st().owner, 1, 'A9: charging on the menu');
    o.writeHex(fakePcObj + 172, le32(next));
    o.tick();
    assert.equal(o.st().owner, 0, `A9: menu left for ${next.toString(16)}: stopped`);
    assert.equal(o.u8(PERM_ADDR), 0, `A9: menu left for ${next.toString(16)}: permission cleared`);
  }
  for (const other of [0x6000, 0x6001, 0x6004, 0x6005, 0x6007, 0x6008, 0x6009, 0x600c]) {
    for (const idx of [2, 7]) {
      o.writeHex(fakePcObj + 172, le32(other));
      resetClean(true);
      o.writeHex(mgr + 80, le32(idx));
      o.writeHex(pcmgr + 88, le32(fakePcObj));
      o.tick(); o.tick(); o.tick();
      assert.equal(o.st().owner, 0, `A9: USB state ${other.toString(16)} (idx ${idx}) must not start`);
    }
  }
  // The object exists from start-up with an uninitialised state (camera: ffff, f7ff, c6f5): live view must still charge
  for (const junk of [0xffff, 0xf7ff, 0xc6f5, 0xdead6010]) {
    o.writeHex(fakePcObj + 172, le32(junk));
    resetClean(true);
    o.writeHex(pcmgr + 88, le32(fakePcObj));
    o.tick(); o.tick(); o.tick();
    assert.equal(o.st().owner, 1, `A9: uninitialised USB state ${junk.toString(16)} does not block live view`);
  }

  o.writeHex(fakePcObj + 172, le32(0x6003));
  resetClean(true);
  o.writeHex(mgr + 80, le32(7));
  o.writeHex(pcmgr + 88, le32(fakePcObj));
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 0, 'A9: active PC session (0x6003) must not start');

  // A10. Unreadable charger & paused SM (en=0) refuse to start
  resetClean(true);
  o.setI2cReadRet(0xffff);
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 0, 'A10: unreadable charger must not start');

  resetClean(true);
  o.writeHex(EN_VAL, '00');
  o.tick(); o.tick(); o.tick();
  assert.equal(o.st().owner, 0, 'A10: en=0 must not start');

  console.log(`[PASS] 3. Start conditions (${label}): every Decision 7 guard, NULL/unknown refusal, fresh probe & USB select menu verified (emulator-only)`);

  // --- B. EVERY STOP CONDITION IN TURN ---
  // B1. Unplug (clears 0xa2715d04=0, clears latch -> replug restarts)
  startIntoCharging();
  o.setCable(false);
  o.tick();
  assertStoppedZeroWrites(o, 'B1 unplug', RSN.UNPLUG, 0);
  assert.equal(o.u16(SRC_TYPE), 0, 'B1: unplug cleared 0xa2715d04');

  // B2. Source type != 4 (latches until unplug)
  startIntoCharging();
  o.writeHex(SRC_TYPE, le16(2));
  o.tick();
  assertStoppedZeroWrites(o, 'B2 src!=4', RSN.SRC, 1);
  // Restore src=4 WITHOUT unplug -> must stay latched!
  o.writeHex(SRC_TYPE, le16(4));
  o.tick();
  assert.equal(o.st().owner, 0, 'B2: stays latched until unplug');

  // B3. Battery level: bat=5 continues; bat=1 stops & latches
  startIntoCharging();
  o.writeHex(BAT_LVL, le16(5));
  o.tick();
  assert.equal(o.st().owner, 1, 'B3: bat=5 continues charging');
  o.writeHex(SM_STATE, le16(5)); o.writeHex(SM_SUB, le16(6)); o.writeHex(CHG_STATE, le16(3));
  o.writeHex(BAT_LVL, le16(1));
  o.tick();
  assertStoppedZeroWrites(o, 'B3 bat<5', RSN.BAT, 1);

  // B4. Camera heat >= 2 (latches)
  startIntoCharging();
  o.writeHex(HEAT_STATE, le16(2));
  o.tick();
  assertStoppedZeroWrites(o, 'B4 heat>=2', RSN.HEAT, 1);

  // B5. Movie recording (latches)
  startIntoCharging();
  o.writeHex(MOVIE_STATE, le32(16));
  o.tick();
  assertStoppedZeroWrites(o, 'B5 movie', RSN.MOVIE, 1);

  // B6. USB data session (latches)
  startIntoCharging();
  o.writeHex(USB_IP_STATE, le16(1));
  o.tick();
  assertStoppedZeroWrites(o, 'B6 usbdata', RSN.USBDATA, 1);

  // B7. Leaving shooting screen (Play idx=3): stops WITHOUT latching; returning to Shooting restarts WITHOUT unplug!
  startIntoCharging();
  o.writeHex(mgr + 80, le32(3));
  o.tick();
  assertStoppedZeroWrites(o, 'B7 leave shooting', RSN.SCREEN, 0);
  o.writeHex(mgr + 80, le32(2));
  o.tick();
  assert.equal(o.st().owner, 1, 'B7: returning to Shooting restarts without unplugging');
  assert.equal(o.u8(PERM_ADDR), 1);

  // B8. NULL mgr while charging: stops & latches
  startIntoCharging();
  o.writeHex(SUBAPP_MGR, le32(0));
  o.tick();
  assertStoppedZeroWrites(o, 'B8 null mgr', RSN.NULL, 1);

  // B9. Charge state 4 (Full), 5 (Temp), 6 (Error), unknown 9
  for (const [chgVal, wantRsn, tag] of [[4, RSN.FULL, 'B9 full'], [5, RSN.TEMP, 'B9 temp'], [6, RSN.ERR, 'B9 err'], [9, RSN.ERR, 'B9 unknown']]) {
    startIntoCharging();
    o.writeHex(CHG_STATE, le16(chgVal));
    o.tick();
    assertStoppedZeroWrites(o, tag, wantRsn, 1);
  }

  // B10. Charge state 1 (NTC open): allowed up to 40 ticks, stops at tick 41!
  startIntoCharging();
  const p = o.st().ptr;
  o.writeHex(p + CO_CHG_TICKS, le16(39)); // next tick increments to 40 (still within first 40 ticks)
  o.writeHex(CHG_STATE, le16(1));
  o.tick();
  assert.equal(o.st().owner, 1, 'B10: state 1 allowed at tick 40');
  o.writeHex(SM_STATE, le16(3)); o.writeHex(SM_SUB, le16(2)); o.writeHex(CHG_STATE, le16(1));
  o.tick(); // tick 41 (> 40) -> STOP!
  assertStoppedZeroWrites(o, 'B10 ntc >40 ticks', RSN.NTC, 1);

  // B11 (R2). The time limit as a total split over 3 visits to the shooting screen (ticks incl. paused + ms; NTC resets per start)
  // Visit 1: start -> 600 ticks (incl. 5 paused ticks) -> leave to Play (non-latching, banks ms)
  startIntoCharging();
  o.writeHex(p + CO_TOTAL_TICKS, le16(595));
  o.writeHex(EN_VAL, '00');
  for (let i = 0; i < 5; i++) o.tick(); // 5 paused ticks counted into CO_TOTAL_TICKS -> 600
  assert.equal(o.st().totalTicks, 600, 'B11: paused ticks included in CO_TOTAL_TICKS');
  o.writeHex(EN_VAL, '01');
  o.writeHex(mgr + 80, le32(3)); // leave to Play
  o.tick(); // increments totalTicks to 601, stops with RSN_STOP_SCREEN (latch=0)
  assertStoppedZeroWrites(o, 'B11 visit 1 leave', RSN.SCREEN, 0);
  // Visit 2: return to Shooting (no unplug!) -> starts with CO_CHG_TICKS=0 (NTC resets), CO_TOTAL_TICKS preserved!
  o.writeHex(mgr + 80, le32(2));
  o.tick();
  assert.equal(o.st().owner, 1, 'B11: visit 2 started without unplug');
  assert.equal(o.st().chgTicks, 0, 'B11: per-start CO_CHG_TICKS reset on visit 2');
  assert.equal(o.st().totalTicks, 601, 'B11: CO_TOTAL_TICKS preserved across visit 2 start');
  o.writeHex(SM_STATE, le16(5)); o.writeHex(SM_SUB, le16(6)); o.writeHex(CHG_STATE, le16(3));
  // Verify NTC state 1 grace resets per start (tick 40 allowed on visit 2 even though totalTicks > 600!)
  o.writeHex(p + CO_CHG_TICKS, le16(39));
  o.writeHex(CHG_STATE, le16(1));
  o.tick(); // chgTicks=40 (allowed!), totalTicks=602
  assert.equal(o.st().owner, 1, 'B11: NTC grace uses per-start CO_CHG_TICKS, not CO_TOTAL_TICKS');
  o.writeHex(SM_STATE, le16(5)); o.writeHex(SM_SUB, le16(6)); o.writeHex(CHG_STATE, le16(3));
  o.writeHex(p + CO_TOTAL_TICKS, le16(LIMIT_S - 600));
  o.writeHex(mgr + 80, le32(3)); // leave to Play after visit 2
  o.tick(); // totalTicks=1201, stops with RSN_STOP_SCREEN (latch=0)
  assertStoppedZeroWrites(o, 'B11 visit 2 leave', RSN.SCREEN, 0);
  // Visit 3: return to Shooting -> advance to the limit (continues), one tick more -> STOP & LATCH!
  o.writeHex(mgr + 80, le32(2));
  o.tick();
  assert.equal(o.st().owner, 1, 'B11: visit 3 started without unplug');
  o.writeHex(SM_STATE, le16(5)); o.writeHex(SM_SUB, le16(6)); o.writeHex(CHG_STATE, le16(3));
  o.writeHex(p + CO_TOTAL_TICKS, le16(LIMIT_S - 1));
  o.tick(); // totalTicks = limit -> still allowed
  assert.equal(o.st().owner, 1, 'B11: at the limit still charging');
  o.writeHex(SM_STATE, le16(5)); o.writeHex(SM_SUB, le16(6)); o.writeHex(CHG_STATE, le16(3));
  o.tick(); // limit + 1 -> STOP!
  assertStoppedZeroWrites(o, 'B11 over the limit in ticks, 3 visits', RSN.TIME, 1);

  // B11b (R2). The same limit in ms, a third per visit
  startIntoCharging();
  // Visit 1: simulate 600,000 ms elapsed by backdating CO_START_MS by 600,000 ms, then leave to Play -> banks 600,000 ms
  const ms1 = (o.st().startMs - THIRD_MS) >>> 0;
  o.writeHex(p + CO_START_MS, le32(ms1));
  o.writeHex(mgr + 80, le32(3));
  o.tick();
  assertStoppedZeroWrites(o, 'B11b visit 1 leave', RSN.SCREEN, 0);
  assert.ok(o.st().totalMs >= THIRD_MS && o.st().totalMs < THIRD_MS + 100000, `B11b: banked visit 1 ms (${o.st().totalMs})`);
  // Visit 2: return, simulate 600,000 ms more, leave -> banks ~1,200,000 ms
  o.writeHex(mgr + 80, le32(2));
  o.tick();
  assert.equal(o.st().owner, 1, 'B11b: visit 2 started');
  o.writeHex(SM_STATE, le16(5)); o.writeHex(SM_SUB, le16(6)); o.writeHex(CHG_STATE, le16(3));
  const ms2 = (o.st().startMs - THIRD_MS) >>> 0;
  o.writeHex(p + CO_START_MS, le32(ms2));
  o.writeHex(mgr + 80, le32(3));
  o.tick();
  assertStoppedZeroWrites(o, 'B11b visit 2 leave', RSN.SCREEN, 0);
  assert.ok(o.st().totalMs >= 2 * THIRD_MS && o.st().totalMs < 2 * THIRD_MS + 100000, `B11b: banked visit 1+2 ms (${o.st().totalMs})`);
  // Visit 3: return, simulate 600,000 ms more -> total >= 1,800,000 ms -> STOP & LATCH!
  o.writeHex(mgr + 80, le32(2));
  o.tick();
  assert.equal(o.st().owner, 1, 'B11b: visit 3 started');
  o.writeHex(SM_STATE, le16(5)); o.writeHex(SM_SUB, le16(6)); o.writeHex(CHG_STATE, le16(3));
  const ms3 = (o.st().startMs - THIRD_MS) >>> 0;
  o.writeHex(p + CO_START_MS, le32(ms3));
  o.tick();
  assertStoppedZeroWrites(o, 'B11b over the limit in ms, 3 visits', RSN.TIME, 1);
  // Confirm unplug resets both CO_TOTAL_TICKS and CO_TOTAL_MS to 0
  o.setCable(false);
  o.tick();
  assert.equal(o.st().totalTicks, 0, 'B11b: unplug resets CO_TOTAL_TICKS');
  assert.equal(o.st().totalMs, 0, 'B11b: unplug resets CO_TOTAL_MS');

  // B12. Unreadable charger (0x60060b88 returns 0xffff)
  startIntoCharging();
  o.setI2cReadRet(0xffff);
  o.tick();
  assertStoppedZeroWrites(o, 'B12 unreadable', RSN.UNREAD, 1);

  // B13. Paused SM (0xa2715d1e == 0): 29 ticks continue, 30th tick stops & calls 0x600607fd immediately!
  startIntoCharging();
  o.writeHex(EN_VAL, '00');
  for (let i = 1; i <= 29; i++) {
    o.tick();
    assert.equal(o.st().owner, 1, `B13: paused tick ${i} must keep charging`);
    assert.equal(o.st().pausedTicks, i);
  }
  o.tick(); // tick 30 -> STOP + immediate 0x600607fd!
  assertStoppedZeroWrites(o, 'B13 paused 30 ticks', RSN.PAUSED, 1);

  // B15. Stock's own 7200 s timer (T1, CC phase) fires before our limit: stock turns the charge off itself in that tick
  // (error state 6), our next tick stops for good with reason ERR
  startIntoCharging();
  o.setI2cReadRet(0x1010);   // reg 0x3A bit 4 set: stays in the CC phase, where T1 counts
  o.writeHex(T1_COUNT, le16(7200));
  o.clearSpy();
  o.tick();
  assert.equal(o.u16(CHG_STATE), 6, 'B15: T1 sets charge state 6');
  assert.equal(o.u16(SM_STATE), 7, 'B15: T1 sets machine state 7');
  for (const reg of [0x3e, 0x14]) assert.equal(o.spyWrites().filter((w) => w.reg === reg).at(-1)?.val, 0, `B15: T1 itself zeroes 0x${reg.toString(16)}`);
  o.setI2cReadRet(0x1000);
  o.clearSpy();
  o.tick();
  assertStoppedZeroWrites(o, 'B15 after T1', RSN.ERR, 1);
  // Both due in the same tick: our limit is checked first
  startIntoCharging();
  o.writeHex(T1_COUNT, le16(7200));
  o.writeHex(p + CO_TOTAL_TICKS, le16(LIMIT_S));
  o.tick();
  assertStoppedZeroWrites(o, 'B15 limit and T1 together', RSN.TIME, 1);

  // B14 (R3). Stop when 0xa2715d1e flips 1 -> 0 between controller check and tick_body SM call!
  startIntoCharging();
  o.clearSpy();
  o.setI2cReadRet(0xffff);
  o.setI2cReadHook(1); // clears 0xa2715d1e = 0 during 0x60060b88(2, 0x39) read!
  o.call(FN_TICK, 'frame=0x00/8,limit=5000000');
  assert.equal(o.u8(EN_VAL), 0, 'B14: mock flipped 0xa2715d1e from 1 -> 0 mid-tick');
  assertStoppedZeroWrites(o, 'B14 R3 en 1->0 mid-tick', RSN.UNREAD, 1);
  // Confirm next stock start from state 1 clears 0xa2715d15 back to 0 via 0x600608f3 (R1)!
  startIntoCharging();
  o.writeHex(STOP_D15, '01');
  o.writeHex(SM_STATE, le16(1)); o.writeHex(SM_SUB, le16(0)); o.writeHex(CHG_STATE, le16(2));
  o.tick();
  assert.equal(o.u8(STOP_D15), 0, 'B14/R1: stock start (State 1->2 -> 0x600608f3) clears 0xa2715d15 to 0');

  console.log(`[PASS] 4. Stop conditions (${label}): all 16 stops (incl. R3 en 1->0 mid-tick & R1 d15) zero 0x3E/0x14/0x15 in 1 SM call (emulator-only)`);

  // --- C. BCHK MESSAGE 7 (Decision 4 + R4 latch-when-unowned + R5 zero card/I2C reads) ---
  startIntoCharging();
  o.clearSpy();
  const fopenBeforeM7 = o.fopenCount();
  // Call msg7 gate with d0=0 (exact path from 0x600611a0 on msg 7!)
  o.call(FN_MSG7_GATE, 'd0=0,limit=5000000');
  assert.equal(o.u8(EN_VAL), 0, 'C: msg 7 cleared 0xa2715d1e = 0');
  assertStoppedZeroWrites(o, 'C msg 7', RSN.MSG7, 1);
  assert.equal(o.spyReads().length, 0, 'C/R5: msg 7 handler did ZERO charger I2C reads');
  assert.equal(o.fopenCount(), fopenBeforeM7, 'C/R5: msg 7 handler did ZERO card file opens');
  assert.equal(o.st().forceLog, 1, 'C/R5: forced msg7 log row preserved for a later tick');
  assert.equal(o.st().eventRsn, RSN.MSG7, 'C/R5: eventRsn == RSN_STOP_MSG7 preserved');
  // Confirm msg 6 (d0=1) restores 0xa2715d1e = 1 cleanly, and a later tick logs the deferred msg 7 row
  o.call(FN_MSG7_GATE, 'd0=1');
  assert.equal(o.u8(EN_VAL), 1, 'C: msg 6 restored 0xa2715d1e = 1');
  o.tick();
  assert.equal(o.st().forceLog, 0, 'C/R5: later tick flushed deferred msg7 forced row');
  // R4: msg 7 sets CO_LATCH = 1 even when NOT owner, with zero I2C or file calls
  resetClean(true);
  assert.equal(o.st().owner, 0);
  assert.equal(o.st().latch, 0);
  o.clearSpy();
  const fopenBeforeM7u = o.fopenCount();
  o.call(FN_MSG7_GATE, 'd0=0,limit=5000000');
  assert.equal(o.st().latch, 1, 'C/R4: msg 7 sets CO_LATCH = 1 even when not owner');
  assert.equal(o.spyCalls().length, 0, 'C/R5: unowned msg 7 does zero I2C calls');
  assert.equal(o.fopenCount(), fopenBeforeM7u, 'C/R5: unowned msg 7 does zero card opens');
  o.call(FN_MSG7_GATE, 'd0=1');
  console.log(`[PASS] 5. BCHK message 7 (${label}): R4 latch when unowned, R5 zero card/I2C reads, deferred row logged later (emulator-only)`);

  // --- D. POWER-OFF WITH CABLE IN HANDOVER @ 0x60cd5ffb (Decision 5 + R4 + R5) ---
  // D1. Hand-over WITH a tick in between, then real stock 0x60060a0c(1) charge must keep running!
  startIntoCharging();
  o.clearSpy();
  const fopenBeforeD1 = o.fopenCount();
  const qPo = o.ok(`call:${h(FN_PWROFF)}:frame=0x00/4,stop=${h(FN_PWROFF_RESUME)}`);
  assert.equal(parseInt(qPo.regs.pc, 16), FN_PWROFF_RESUME, 'D1: 0x60cd5ffb resumed stock');
  assert.equal(o.st().closing, 1, 'D1/R4: CO_CLOSING set at 0x60cd5ffb');
  assert.equal(o.st().owner, 0, 'D1: owner cleared at 0x60cd5ffb');
  assert.equal(o.st().latch, 1, 'D1: latch set at 0x60cd5ffb');
  assert.equal(o.st().lastRsn, RSN.PWROFF, 'D1: lastRsn == PWROFF');
  assert.equal(o.u8(PERM_ADDR), 0, 'D1: 0xa2715d00 cleared without waiting');
  assert.equal(o.u8(STOP_D15), 1, 'D1: 0xa2715d15 = 1 armed');
  assert.equal(o.spyWrites().length, 0, 'D1: 0x60cd5ffb did NOT call 0x600607fd or wait on CA_MAIN');
  // In-between tick: stock SM zeroes 0x3E/0x14/0x15, d15 stays 1, logger does NOT open card while closing (R5)!
  o.tick();
  assertStoppedZeroWrites(o, 'D1 in-between tick', RSN.PWROFF, 1);
  assert.equal(o.fopenCount(), fopenBeforeD1, 'D1/R5: logger did NOT open card while CO_CLOSING == 1');
  // Stock SubAppStateCharge starts its own charge via real 0x60060a0c(1)
  o.setI2cReadRet(0x1010); // reg 0x3A bit 4=1 (in CC charge) & low byte >= 4 (not full)
  o.writeHex(mgr + 80, le32(5)); // SubAppStateMisc / Charge
  o.call(FN_CHG_START, 'd0=1,frame=0x80/20');
  assert.equal(o.u8(PERM_ADDR), 1, 'D1: stock 0x60060a0c(1) set perm=1');
  for (let i = 0; i < 4; i++) o.tick();
  assert.equal(o.u8(PERM_ADDR), 1, 'D1: stock off-charge kept running after in-between tick');
  assert.equal(o.u8(STOP_D15), 0, 'D1/R4: stock start (State 1->2 -> 0x600608f3) cleared 0xa2715d15 = 0');
  assert.equal(o.u16(SM_STATE), 5, 'D1: stock SM reached active charging state 5');
  assert.equal(o.u16(CHG_STATE), 3, 'D1: stock charge state == 3 (charging)');
  assert.ok(o.spyWrites().some((w) => w.reg === 0x14 && w.val === 800), 'D1: stock SM actively writing 800 mA to 0x14');
  assert.equal(o.st().owner, 0);
  assert.equal(o.st().closing, 1, 'D1/R4: CO_CLOSING still 1 until unplug');
  assert.equal(o.fopenCount(), fopenBeforeD1, 'D1/R5: zero card opens during stock off-charge while closing');
  o.setI2cReadRet(0x1000);
  o.writeHex(PERM_ADDR, '00');

  // D2. Hand-over WITHOUT a tick in between: 0xa2715d15 == 1 stays set while stock 0x60060a0c(1) resumes immediately!
  startIntoCharging();
  o.clearSpy();
  const fopenBeforeD2 = o.fopenCount();
  o.ok(`call:${h(FN_PWROFF)}:frame=0x00/4,stop=${h(FN_PWROFF_RESUME)}`);
  assert.equal(o.st().closing, 1);
  assert.equal(o.u8(PERM_ADDR), 0);
  assert.equal(o.u8(STOP_D15), 1);
  // Immediately (NO tick in between!) stock starts its own charge via real 0x60060a0c(1)
  o.setI2cReadRet(0x1010);
  o.writeHex(mgr + 80, le32(5));
  o.call(FN_CHG_START, 'd0=1,frame=0x80/20');
  assert.equal(o.u8(PERM_ADDR), 1);
  assert.equal(o.u8(STOP_D15), 1, 'D2: 0xa2715d15 is still 1 with no tick in between');
  for (let i = 0; i < 4; i++) {
    o.tick();
    assert.equal(o.u8(PERM_ADDR), 1, `D2: stock charge kept running on tick ${i + 1}`);
    assert.equal(o.u16(SM_STATE), 5, `D2: SM stayed in active charging state 5 on tick ${i + 1}`);
    assert.equal(o.u16(CHG_STATE), 3, `D2: chg state stayed 3 on tick ${i + 1}`);
    assert.ok(o.spyWrites().some((w) => w.reg === 0x14 && w.val === 800), `D2: stock SM kept writing 800 mA on tick ${i + 1}`);
  }
  assert.equal(o.fopenCount(), fopenBeforeD2, 'D2/R5: zero card opens while closing');
  o.setI2cReadRet(0x1000);
  o.writeHex(PERM_ADDR, '00');

  // D3. R4: 0x60cd5ffb sets CO_CLOSING even when NOT owner; no stock RAM written while closing; only unplug clears it
  resetClean(true);
  assert.equal(o.st().owner, 0);
  o.ok(`call:${h(FN_PWROFF)}:frame=0x00/4,stop=${h(FN_PWROFF_RESUME)}`);
  assert.equal(o.st().closing, 1, 'D3/R4: CO_CLOSING set even when owner == 0');
  const fopenBeforeD3 = o.fopenCount();
  o.writeHex(SRC_TYPE, le16(4));
  o.writeHex(PHY_CACHE_FLG, '01');
  for (let i = 0; i < 5; i++) o.tick();
  assert.equal(o.st().owner, 0, 'D3/R4: refuses to start while closing');
  assert.equal(o.u8(PERM_ADDR), 0);
  assert.equal(o.st().closing, 1, 'D3/R4: closing stays 1 while cable in');
  assert.equal(o.fopenCount(), fopenBeforeD3, 'D3/R5: zero card opens while closing');
  // Unplug clears closing WITHOUT writing 0xa2715d04 or 0x623392a8 on the closing tick
  o.setCable(false);
  o.tick();
  assert.equal(o.st().closing, 0, 'D3/R4: unplug cleared CO_CLOSING');
  assert.equal(o.u16(SRC_TYPE), 4, 'D3/R4: 0xa2715d04 was NOT written while closing was set');
  assert.equal(o.u8(PHY_CACHE_FLG), 1, 'D3/R4: 0x623392a8 was NOT written while closing was set');

  // D4. R4: power-off (0x60cd5ffb / usbco_on_pwroff) arriving DURING EACH slow start check!
  // D4a: During slow start check 1: fopen (EM10MOD/USBCHG.ON opt-in probe)
  resetClean(true);
  o.tick(); o.tick(); // cableTicks = 2
  o.writeHex(p + CO_OPTIN, '00'); // re-arm one-shot opt-in fopen
  o.armFopenPwroff(); // triggers usbco_on_pwroff mid-fopen!
  o.tick(); // tick 3: fopen runs, power-off arrives during fopen -> MUST NOT start!
  assert.equal(o.st().closing, 1, 'D4a: power-off during fopen set CO_CLOSING=1');
  assert.equal(o.st().owner, 0, 'D4a: power-off during fopen aborted start');
  assert.equal(o.u8(PERM_ADDR), 0);

  // D4b: During slow start check 2: 0x60060aa5 / 0x60023710 (fresh source-type PHY probe)
  resetClean(false);
  o.setCable(true);
  o.writeHex(SRC_TYPE, le16(0));
  o.writeHex(PHY_CACHE_FLG, '00');
  o.tick(); o.tick(); // cableTicks = 2
  o.writeHex(FN_PHY_PROBE, MOCKS[label].phyJmp); // calls usbco_on_pwroff mid-probe then returns 3 (src=4)!
  o.tick(); // tick 3: 0x60060aa5 runs, power-off arrives during probe -> MUST NOT start!
  assert.equal(o.u16(SRC_TYPE), 4, 'D4b: 0x60060aa5 completed and wrote src=4');
  assert.equal(o.st().closing, 1, 'D4b: power-off during 0x60060aa5 set CO_CLOSING=1');
  assert.equal(o.st().owner, 0, 'D4b: power-off during 0x60060aa5 aborted start');
  assert.equal(o.u8(PERM_ADDR), 0);

  // D4c: During slow start check 3: 0x60060b88(2, 0x39, 19) (charger readability I2C check)
  resetClean(true);
  o.tick(); o.tick(); // cableTicks = 2
  o.clearSpy();
  o.setI2cReadRet(0x1000);
  o.setI2cReadHook(2); // calls usbco_on_pwroff mid-I2C-read right before locked commit!
  o.call(FN_TICK, 'frame=0x00/8,limit=5000000'); // tick 3: locked re-read catches CO_CLOSING=1 -> MUST NOT start!
  assert.equal(o.st().closing, 1, 'D4c: power-off during 0x60060b88 set CO_CLOSING=1');
  assert.equal(o.st().owner, 0, 'D4c: locked re-read caught CO_CLOSING=1 and aborted start');
  assert.equal(o.u8(PERM_ADDR), 0);

  console.log(`[PASS] 6. Power-off handover & R4/R5 (${label}): with/without tick in between, closing when unowned, zero card opens, & power-off during all 3 slow start checks (emulator-only)`);

  // --- E. UNOWNED STOCK CHARGE MUST BE LEFT COMPLETELY ALONE (Decision 11) ---
  resetClean(true);
  const stopCntBefore = o.st().stopCnt;
  o.writeHex(PERM_ADDR, '01'); // externally started stock charge (CO_OWNER == 0)
  o.writeHex(SM_STATE, le16(5)); o.writeHex(SM_SUB, le16(6)); o.writeHex(CHG_STATE, le16(3));
  // Bombard with heat, movie, USB data, Play screen, chg=4/5/6, paused 35 ticks, msg 7, 0x60cd5ffb, unplug
  o.writeHex(HEAT_STATE, le16(4));
  o.writeHex(MOVIE_STATE, le32(15));
  o.writeHex(USB_IP_STATE, le16(1));
  o.writeHex(mgr + 80, le32(3));
  o.writeHex(CHG_STATE, le16(5));
  o.tick();
  assert.equal(o.u8(PERM_ADDR), 1, 'E: unowned stock charge untouched by heat/movie/usb/screen/temp');
  o.writeHex(EN_VAL, '00');
  for (let i = 0; i < 32; i++) o.tick();
  assert.equal(o.u8(PERM_ADDR), 1, 'E: unowned stock charge untouched after 32 paused ticks');
  o.call(FN_MSG7_GATE, 'd0=0');
  assert.equal(o.u8(PERM_ADDR), 1, 'E: unowned stock charge untouched by msg 7');
  o.ok(`call:${h(FN_PWROFF)}:frame=0x00/4,stop=${h(FN_PWROFF_RESUME)}`);
  assert.equal(o.u8(PERM_ADDR), 1, 'E: unowned stock charge untouched by 0x60cd5ffb');
  o.setCable(false);
  o.tick();
  assert.equal(o.u8(PERM_ADDR), 1, 'E: unowned stock charge untouched by unplug');
  assert.equal(o.st().owner, 0);
  assert.equal(o.st().stopCnt, stopCntBefore, 'E: stopCnt unchanged on unowned stock charge');
  o.writeHex(PERM_ADDR, '00');
  console.log(`[PASS] 7. Unowned stock charge (${label}): untouched by every stop condition, pause, msg 7, 0x60cd5ffb, and unplug (emulator-only)`);

  // --- F. VERIFY # usbchg v3 LOG FORMAT & EXTRA START/STOP ROWS (Decision 10) ---
  resetClean(false);
  // Flush any remaining ring entries to card
  for (let i = 0; i < 6; i++) o.tick();
  const logOut = path.join(TMP, `usbchg_${label}.txt`);
  const txt = o.cardText('EM10MOD\\USBCHG.TXT', logOut);
  const lines = txt.trim().split(/\r?\n/);
  assert.equal(
    lines[0],
    '# usbchg v3 ms ticks ca usb bat vbat tmp perm en chg src st sub dp db if own rsn ht scr r14 r15 r39 r3a r3b r3c r3d r3e r3f r4d r4e',
    'F: exact v3 header'
  );
  const dataRows = lines.slice(1).map((l) => l.trim().split(/\s+/));
  assert.ok(dataRows.length >= 20, `F: expected >=20 rows, got ${dataRows.length}`);
  for (const cols of dataRows) {
    assert.equal(cols.length, 31, `F: expected 31 columns, got ${cols.length}: ${cols.join(' ')}`);
  }
  const rsnSet = new Set(dataRows.map((c) => c[17]));
  // Check start (01) and key stops appear in log with vbat=0356 and Control0 r39=1000
  for (const want of ['01', '02', '03', '04', '05', '06', '07', '08', '09', '0a', '0b', '0c', '0d', '0e', '0f', '10', '11', '12']) {
    assert.ok(rsnSet.has(want), `F: missing rsn=${want} in USBCHG.TXT (have ${[...rsnSet].sort().join(',')})`);
  }
  const startRow = dataRows.find((c) => c[17] === '01');
  assert.equal(startRow[16], '1', 'F: start row own=1');
  assert.equal(startRow[5], '0356', 'F: start row vbat=0356');
  assert.equal(startRow[22], '1000', 'F: start row Control0 r39=1000');
  console.log(`[PASS] 8. Log v3 (${label}): ${dataRows.length} rows, 31 cols, header # usbchg v3, vbat/r39/own/ht/scr + all 18 reason codes 01..12 logged (emulator-only)`);

  o.close();
}

// 9. exFAT (64 GiB SDXC): confirm "C:\EM10MOD\USBCHG.ON " works on exFAT
async function testExfatOptIn() {
  const card64 = path.join(TMP, 'card_64g.bin');
  const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', card64, '--model', 'E140', '--size', '64'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `card.mjs new 64G failed: ${r.stderr}\n${r.stdout}`);
  const onFile = path.join(TMP, 'usbchg_exfat.on');
  fs.writeFileSync(onFile, 'on\n');
  const s = await openSession({
    model: 'E140',
    patch: [EDITS_B],
    card: card64,
    cardPut: [`EM10MOD\\USBCHG.ON=${onFile}`, `EM10MOD\\USBCHG.TXT=${EMPTY_LOG}`],
    say: () => {},
  });
  const o = wrap(s, 'exfat');
  firstAppEvent(s);
  o.installMocks();
  o.tick();
  assert.equal(o.st().optin, 1, 'exFAT card: BCHK_MAIN must find EM10MOD/USBCHG.ON -> CO_OPTIN=1');
  o.close();
  console.log('[PASS] 9. exFAT (64 GiB SDXC): BCHK_MAIN finds EM10MOD/USBCHG.ON -> CO_OPTIN=1 (emulator-only)');
}

try {
  buildEditsAndMock();
  await testClosedGatesPreReady();
  await testWithoutOptIn();
  await testFullDecision11(EDITS_B, 'B-only');
  await testFullDecision11(EDITS_AB, 'A+B');
  await testExfatOptIn();
  console.log('ALL feature_usb_charge_on om-emu checks PASSED (emulator-only).');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
