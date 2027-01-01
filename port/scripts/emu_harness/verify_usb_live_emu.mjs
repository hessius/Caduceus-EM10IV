#!/usr/bin/env node
/**
 * om-emu verifier for feature_usb_live (--usb-live, Part A of port/docs/usb_charging_phase2.md).
 * All results are emulator-only (om-emu has no USB PHY D+/D- charger hardware, so 0x60023710 is stubbed
 * in emu RAM to 0, 1, and 3 to exercise every source-type branch).
 *
 *   node port/scripts/emu_harness/verify_usb_live_emu.mjs
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSession, firstAppEvent } from './e140_session.mjs';

const ME = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(ME), '../../..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-usblive-'));
const EDITS_ON = path.join(TMP, 'edits_on.json');
const SYMS_JSON = path.join(TMP, 'syms.json');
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

// Fixed RAM slots & verified E140 addresses (moved to 2 B slot 0xa2682ce6..0xa2682ce7; 0xa2682cec..cff reserved)
const UL_FLAGS = 0xa2682ce6;        // [1:0]=OPTIN (0..2), [2]=SUPP (0..1), [6:4]=LAST_SRC (0..4)
const UL_BUSY = 0xa2682ce7;         // 0 = idle, 1 = fresh check busy
const UL_BASE_CACHED = 0x62682ce6;

const KEY_GRP0 = 0xa272bd40;        // byte 0 bit 3 (0x08): 1 = no cable, 0 = cable present (0x60116927(0x400))
const MOD9_STATE = 0x61fa74a0 + 9 * 4; // 0x6076a695(9) table entry; 0 = normal (om-emu S-TAKEOVER sets 2)
const PHY_CACHE_FLG = 0x623392a8;
const PHY_CACHE_VAL = 0x623392ac;
const USB_IP_STATE = 0x6233921c;
const SRC_TYPE_RAM = 0xa2715d04;
const PERM_ADDR = 0xa2715d00;
const BOOT_WORK = 0x6233a26c;
const SUBAPP_MGR = 0x6233a3a0;
const MEDIA_STATUS = 0x61fa9020;

const FN_KEY_STATE = 0x60116927;
const FN_PHY_PROBE = 0x60023710;    // frame [d2,d3,a2],16 -> returns 0 (src 2), 1 (src 3), 3 (src 4)
const FN_HFW_POST = 0x6081f1a5;     // OlyHfwSystemEventForwarding::post(a0, d0=evt 7|8, d1=0), frame [d2,d3,a2,a3],32
const FN_HFW_CONN_SITE = 0x6076f100;
const FN_HFW_DISC_SITE = 0x6076f11a;
const FN_HFW_RET1 = 0x6076f12b;
const FN_IS_USB = 0x60cc9e20;
const FN_BOOT_SITE = 0x60cd55a4;
const FN_BOOT_RESUME = 0x60cd55a9;

const h = (x) => `0x${(x >>> 0).toString(16)}`;
const le32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b.toString('hex'); };
const le16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff); return b.toString('hex'); };

let SYMS = {};

function buildEdits() {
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
extra_on = [B.RELEASE_FLAG_MODULES[f] for f in V052 + ["usb_live", "usb_charge_log"]]
spec_on, _, _ = B.build_release_spec(cfg, by_kind, "usblive-emu", "art_filter", "0.5", "full-ux", extra_on, "v2")
if os.environ.get("E140_USB_EDITS"):   # test an exact release edit set
    spec_on = json.load(open(os.environ["E140_USB_EDITS"]))
sec6 = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16)
sec1 = B.sec1_ext_end_for(cfg, spec_on["modules"])
B.audit_edits_against_tails(cfg, dec, spec_on["edits"], B.cfg_allow_sites(cfg, spec_on["modules"]), sec6_ext_end=sec6, sec1_ext_end=sec1)
# Extract symbols from feature_usb_live build via dev module inspection or metadata
open(${JSON.stringify(EDITS_ON)}, "w").write(json.dumps(spec_on))
# Resolve ul_hfw_conn / ul_boot_hook etc. from the exact hook jump edits
ul_edit = [e for e in spec_on["edits"] if "feature_usb_live: Part A" in e.get("why", "")][0]
base = int(ul_edit["addr"], 16)
# Re-run assemble_asm to get symbol map cleanly
mod = B.load_patch_module("feature_usb_live")
src = (mod.HERE / "usblive.s").read_text()
svc = cfg["services"]
syms = {**mod.SYMS, "E140_FOPEN": svc["fopen"], "E140_FCLOSE": svc["fclose"], "E140_UL_NEXT": 0x61228C00}
_, out = B.assemble_asm(src, base, syms, audit=False)
open(${JSON.stringify(SYMS_JSON)}, "w").write(json.dumps(out))
print("BUILT", len(spec_on["edits"]))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `build failed: ${r.stderr}\n${r.stdout}`);
  SYMS = JSON.parse(fs.readFileSync(SYMS_JSON, 'utf8'));
}

function wrap(s, name) {
  const o = {
    ok(t) { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; },
    read(a, n) { return Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex'); },
    u32(a) { return o.read(a, 4).readUInt32LE(0); },
    u16(a) { return o.read(a, 2).readUInt16LE(0); },
    u8(a) { return o.read(a, 1)[0]; },
    optin() { return o.u8(UL_FLAGS) & 3; },
    supp() { return (o.u8(UL_FLAGS) >> 2) & 1; },
    lastSrc() { return (o.u8(UL_FLAGS) >> 4) & 7; },
    writeHex(a, hex) { o.ok(`write:${h(a)}=${hex}`); },
    call(fn, opts = '') {
      const tok = opts ? `call:${h(fn)}:${opts}` : `call:${h(fn)}`;
      const q = o.ok(tok);
      return { d0: parseInt(q.d0, 16), regs: q.regs, end: q.end, steps: q.steps };
    },
    setCable(plugged) {
      const b = o.u8(KEY_GRP0);
      const nb = plugged ? (b & ~0x08) : (b | 0x08);
      o.writeHex(KEY_GRP0, nb.toString(16).padStart(2, '0'));
      assert.equal(o.call(FN_KEY_STATE, 'd0=0x400').d0, plugged ? 0 : 1, `0x60116927(0x400) must reflect cable=${plugged}`);
    },
    stubPhyProbe(val) {
      // mov val,d0 (80 XX); ret [d2,d3,a2],16 (df e0 10)
      assert.ok([0, 1, 3].includes(val), `valid PHY probe value: ${val}`);
      o.writeHex(FN_PHY_PROBE, `80${val.toString(16).padStart(2, '0')}dfe010`);
    },
    // Run OlyHfwDevPower connect (0x6076f100) or disconnect (0x6076f11a) stopping at either 0x6081f1a5 (post event 7/8)
    // or 0x6076f12b (suppressed / return 1). Returns { posted: bool, evt: number|null }.
    runHfwBranch(site) {
      const q = o.ok(`call:${h(site)}:frame=0xb0/24,stop=${h(FN_HFW_POST)},stop=${h(FN_HFW_RET1)}`);
      const pc = parseInt(q.regs.pc, 16);
      if (pc === FN_HFW_POST) return { posted: true, evt: parseInt(q.regs.d0, 16) };
      if (pc === FN_HFW_RET1) return { posted: false, evt: null };
      throw new Error(`${name}: unexpected stop PC ${h(pc)} from ${h(site)}`);
    },
    // Run startServiceBootSubAppStateBoot hook at 0x60cd55a4 stopping at 0x60cd55a9 (d0 = resulting boot_service_work)
    runBootHook() {
      const q = o.ok(`call:${h(FN_BOOT_SITE)}:frame=0xe0/24,stop=${h(FN_BOOT_RESUME)}`);
      assert.equal(parseInt(q.regs.pc, 16), FN_BOOT_RESUME, `boot hook stopped at ${q.regs.pc}`);
      return parseInt(q.regs.d0, 16);
    },
    close() { const q = s.close(); assert.ok(q.ok, `${name}: close: ${JSON.stringify(q.errors)}`); },
  };
  return o;
}

// 1. RAM write-probe on 0xa2682ce6..0xa2682ce7 (and cached 0x62682ce6..e7) on stock firmware (AGENTS.md Rule 7)
async function testRamProbe() {
  const s = await openSession({ model: 'E140', say: () => {} });
  const o = wrap(s, 'ram_probe');
  assert.equal(o.u16(UL_FLAGS), 0, '0xa2682ce6..e7 must start 0 at boot');
  assert.equal(o.u16(UL_BASE_CACHED), 0, '0x62682ce6..e7 must start 0 at boot');
  const sentinel = 0x5ae1;
  o.writeHex(UL_FLAGS, le16(sentinel));
  for (const step of ['wait:1500', 'info', 'wait:500', 'menu', 'wait:500', 'menu', 'wait:500', 's1', 'wait:400', 's2', 'wait:600', 'play', 'wait:500']) {
    o.ok(step);
    assert.equal(o.u16(UL_FLAGS), sentinel, `0xa2682ce6..e7 overwritten after ${step}`);
    assert.equal(o.u16(UL_BASE_CACHED), sentinel, `0x62682ce6..e7 overwritten after ${step}`);
  }
  o.close();
  console.log('[PASS] 1. RAM write-probe: 0xa2682ce6..0xa2682ce7 (and cached 0x62682ce6..e7) starts 0 and untouched across LV/menu/S1/S2/play (emulator-only)');
}

// 2. Without EM10MOD/USBLIVE.ON: 100% stock behaviour for PHY probe 0, 1, and 3 (plug, unplug, boot-with-cable)
async function testWithoutOptIn() {
  const seed = path.join(TMP, 'seed.txt');
  fs.writeFileSync(seed, 'ok\n');
  const s = await openSession({
    model: 'E140',
    patch: [EDITS_ON],
    card: makeCard('no_optin'),
    cardPut: [`EM10MOD\\SEED.TXT=${seed}`],
    say: () => {},
  });
  const o = wrap(s, 'no_optin');
  firstAppEvent(s);
  assert.equal(o.optin(), 2, 'sd_gate must probe EM10MOD/USBLIVE.ON once and set OPTIN=2 when absent');
  o.writeHex(MOD9_STATE, le32(0)); // enable native getUsbState()

  for (const raw of [0, 1, 3]) {
    o.stubPhyProbe(raw);
    o.writeHex(PHY_CACHE_FLG, '00');
    o.setCable(true);
    const conn = o.runHfwBranch(FN_HFW_CONN_SITE);
    assert.deepEqual(conn, { posted: true, evt: 7 }, `without opt-in, raw=${raw} must emit stock HFW event 7`);
    assert.equal(o.supp(), 0, `SUPP stays 0 without opt-in (raw=${raw})`);
    assert.equal(o.call(FN_IS_USB, 'd0=0').d0, 1, `isUsbConnected(0) == 1 without opt-in`);
    assert.equal(o.call(FN_IS_USB, 'd0=1').d0, 1, `isUsbConnected(1) == 1 without opt-in`);

    // Power-on with cable in (boot_service_work == 4): must stay 4 (stock USB menu)
    o.writeHex(BOOT_WORK, le32(4));
    assert.equal(o.runBootHook(), 4, `boot with cable without opt-in (raw=${raw}) must stay 4`);
    assert.equal(o.u32(BOOT_WORK), 4, 'boot_service_work unchanged without opt-in');

    // Unplug: must emit stock HFW event 8
    o.setCable(false);
    const disc = o.runHfwBranch(FN_HFW_DISC_SITE);
    assert.deepEqual(disc, { posted: true, evt: 8 }, `without opt-in, unplug must emit stock HFW event 8`);
  }

  // Also test cold-boot lazy fallback with OPTIN=0 (before sd_gate) and absent USBLIVE.ON -> OPTIN becomes 2, returns 4
  o.writeHex(UL_FLAGS, '00');
  o.stubPhyProbe(3);
  o.writeHex(PHY_CACHE_FLG, '00');
  o.setCable(true);
  o.writeHex(BOOT_WORK, le32(4));
  assert.equal(o.runBootHook(), 4, 'boot fallback without USBLIVE.ON must stay 4');
  assert.equal(o.optin(), 2, 'boot fallback probed once and cached OPTIN=2');
  assert.equal(o.u8(PERM_ADDR), 0, '0xa2715d00 untouched');
  o.close();
  console.log('[PASS] 2. Without EM10MOD/USBLIVE.ON: source stub 0, 1, 3 all stay 100% stock on plug, unplug, isUsbConnected, and boot-with-cable (emulator-only)');
}

// 3. With EM10MOD/USBLIVE.ON: source check 0/1 stock, 3 skips USB menu; plug/unplug, stale-0xa2715d04 fresh check,
//    second-call safety, active USB session safety, power-off/charge handover, and power-on with cable.
async function testWithOptIn() {
  const onFile = path.join(TMP, 'usblive.on');
  fs.writeFileSync(onFile, 'on\n');
  const s = await openSession({
    model: 'E140',
    patch: [EDITS_ON],
    card: makeCard('with_optin'),
    cardPut: [`EM10MOD\\USBLIVE.ON=${onFile}`],
    say: () => {},
  });
  const o = wrap(s, 'with_optin');
  firstAppEvent(s);
  assert.equal(o.optin(), 1, 'sd_gate must probe EM10MOD/USBLIVE.ON once and set OPTIN=1 when present');
  o.writeHex(MOD9_STATE, le32(0)); // enable native getUsbState()

  // 3a. Source stub 0 (-> src 2) and 1 (-> src 3): MUST stay 100% stock!
  for (const [raw, wantSrc] of [[0, 2], [1, 3]]) {
    o.stubPhyProbe(raw);
    o.writeHex(PHY_CACHE_FLG, '00');
    o.setCable(true);
    const conn = o.runHfwBranch(FN_HFW_CONN_SITE);
    assert.deepEqual(conn, { posted: true, evt: 7 }, `with opt-in, raw=${raw} (src=${wantSrc}) must emit stock HFW event 7`);
    assert.equal(o.supp(), 0, `SUPP=0 for raw=${raw}`);
    assert.equal(o.lastSrc(), wantSrc, `LAST_SRC=${wantSrc} for raw=${raw}`);
    assert.equal(o.u16(SRC_TYPE_RAM), wantSrc, `0xa2715d04=${wantSrc} updated by fresh check`);
    assert.equal(o.call(FN_IS_USB, 'd0=1').d0, 1, `isUsbConnected(1) stays 1 for raw=${raw}`);
    o.setCable(false);
    const disc = o.runHfwBranch(FN_HFW_DISC_SITE);
    assert.deepEqual(disc, { posted: true, evt: 8 }, `unplug after raw=${raw} emits stock HFW event 8`);
    assert.equal(o.u8(PHY_CACHE_FLG), 0, 'PHY cache cleared on unplug');
  }

  // 3b. Source stub 3 (-> src 4, wall adapter): skips USB menu, keeps 0x60116927(0x400)==0 and isUsbConnected(0)==1!
  o.stubPhyProbe(3);
  o.writeHex(PHY_CACHE_FLG, '00');
  o.setCable(true);
  const wallConn = o.runHfwBranch(FN_HFW_CONN_SITE);
  assert.deepEqual(wallConn, { posted: false, evt: null }, 'with opt-in + raw=3 (src=4), HFW event 7 must be suppressed');
  assert.equal(o.supp(), 1, 'SUPP=1 on wall adapter');
  assert.equal(o.lastSrc(), 4, 'LAST_SRC=4');
  assert.equal(o.u16(SRC_TYPE_RAM), 4, '0xa2715d04=4');
  assert.equal(o.u8(PHY_CACHE_FLG), 1, 'PHY cache populated by 0x60023639');
  assert.equal(o.call(FN_KEY_STATE, 'd0=0x400').d0, 0, '0x60116927(0x400) NEVER faked (still 0 = cable present)');
  assert.equal(o.call(FN_IS_USB, 'd0=1').d0, 0, 'isUsbConnected(1) == 0 so Play/Shoot/HDMI stay live');
  assert.equal(o.call(FN_IS_USB, 'd0=0').d0, 1, 'isUsbConnected(0) == 1 so power-off still enters SubAppStateCharge');

  // 3c. Second call while plugged in (0x623392a8 == 1): returns 1 safely WITHOUT re-running 0x60023710
  o.stubPhyProbe(0); // poison 0x60023710 to prove 2nd call hits 0x623392a8 cache and does not touch PHY
  assert.equal(o.call(SYMS.ul_check_wall, 'frame=0xf0/24').d0, 1, 'second ul_check_wall call returns cached 1 safely without touching PHY');
  assert.equal(o.u8(UL_BUSY), 0, 'UL_BUSY cleared after second call');

  // 3d. Active USB data session safety (0x6233921c = 1): refuses PHY probe and returns 0 (stock)
  o.writeHex(USB_IP_STATE, le16(1));
  o.writeHex(PHY_CACHE_FLG, '00');
  o.stubPhyProbe(3);
  assert.equal(o.call(SYMS.ul_check_wall, 'frame=0xf0/24').d0, 0, 'active USB session (0x6233921c!=0) must return 0 without probing PHY');
  assert.equal(o.u8(PHY_CACHE_FLG), 0, 'PHY was NOT touched while USB IP active');
  assert.equal(o.call(FN_IS_USB, 'd0=1').d0, 1, 'isUsbConnected(1) reverts to stock 1 when USB IP active');
  o.writeHex(USB_IP_STATE, le16(0));

  // 3e. Unplug while in Shooting (mgr+80 == 2): suppresses HFW event 8 (prevents 0x60cd89ae CAM_MISC_POWER_OFF!), clears SUPP & PHY cache
  const mgr = o.u32(SUBAPP_MGR);
  assert.equal(o.u32(mgr + 80), 2, 'camera is in SubAppStateShooting (idx=2)');
  o.setCable(false);
  const wallDisc = o.runHfwBranch(FN_HFW_DISC_SITE);
  assert.deepEqual(wallDisc, { posted: false, evt: null }, 'unplug from suppressed Shooting session suppresses HFW event 8');
  assert.equal(o.supp(), 0, 'SUPP cleared on unplug');
  assert.equal(o.u8(PHY_CACHE_FLG), 0, 'PHY cache cleared on unplug');
  assert.equal(o.u16(SRC_TYPE_RAM), 4, '0xa2715d04 is STILL stale 4 after unplug (stock behaviour)');

  // 3f. Fresh-check proof: with 0xa2715d04 STILL stale 4, plug a computer (raw=0 -> src=2) -> MUST run fresh check & emit stock event 7!
  o.stubPhyProbe(0);
  o.setCable(true);
  const freshComp = o.runHfwBranch(FN_HFW_CONN_SITE);
  assert.deepEqual(freshComp, { posted: true, evt: 7 }, 'fresh check overrides stale 0xa2715d04==4 and emits stock event 7 for computer (raw=0)');
  assert.equal(o.supp(), 0, 'SUPP=0 for computer');
  assert.equal(o.u16(SRC_TYPE_RAM), 2, '0xa2715d04 updated to 2 by fresh check');
  o.setCable(false);
  assert.deepEqual(o.runHfwBranch(FN_HFW_DISC_SITE), { posted: true, evt: 8 }, 'computer unplug emits stock event 8');

  // 3g. Power-off / SubAppStateCharge handover: plug wall adapter (SUPP=1), switch SubApp idx -> 5 (MISC/Charge), unplug -> MUST emit event 8!
  o.stubPhyProbe(3);
  o.writeHex(PHY_CACHE_FLG, '00');
  o.setCable(true);
  assert.deepEqual(o.runHfwBranch(FN_HFW_CONN_SITE), { posted: false, evt: null }, 'wall adapter suppressed');
  assert.equal(o.supp(), 1);
  o.writeHex(mgr + 80, le32(5)); // simulate SubAppStateMisc / SubAppStateCharge
  o.setCable(false);
  assert.deepEqual(o.runHfwBranch(FN_HFW_DISC_SITE), { posted: true, evt: 8 }, 'unplug during SubAppStateMisc/Charge MUST emit event 8 so charging stops cleanly');
  assert.equal(o.supp(), 0);
  o.writeHex(mgr + 80, le32(2));

  // 3h. Power-on with cable already in (startServiceBootSubAppStateBoot 0x60cd55a4 -> ul_boot_hook), starting with OPTIN=0 (cold boot before sd_gate!)
  for (const [raw, wantWork, wantSupp] of [[0, 4, 0], [1, 4, 0], [3, 1, 1]]) {
    o.writeHex(UL_FLAGS, '00');
    o.writeHex(PHY_CACHE_FLG, '00');
    o.stubPhyProbe(raw);
    o.setCable(true);
    o.writeHex(BOOT_WORK, le32(4));
    assert.equal(o.u32(MEDIA_STATUS), 0xf000, 'MEDIA_STATUS == 0xf000 at endMediaMountSubAppStateBoot');
    const gotWork = o.runBootHook();
    assert.equal(gotWork, wantWork, `boot with cable (raw=${raw}) must produce boot_service_work=${wantWork}, got ${gotWork}`);
    assert.equal(o.u32(BOOT_WORK), wantWork, `0x6233a26c updated to ${wantWork}`);
    assert.equal(o.optin(), 1, 'boot fallback probed USBLIVE.ON once -> OPTIN=1');
    assert.equal(o.supp(), wantSupp, `SUPP=${wantSupp} after boot with raw=${raw}`);
    o.setCable(false);
  }

  assert.equal(o.u8(PERM_ADDR), 0, '0xa2715d00 never modified by feature_usb_live');
  o.close();
  console.log('[PASS] 3. With EM10MOD/USBLIVE.ON: raw=0/1 stock, raw=3 skips USB menu (0x60116927 untouched, isUsbConnected(0)==1 for power-off, (1)==0 for UI), 2nd call cached, USB IP active safe, unplug suppresses event 8 in Shoot & emits in Misc/Charge, stale 0xa2715d04==4 beaten by fresh check, power-on with cable works for raw=0/1/3 (emulator-only)');
}

// 4. exFAT (64 GiB SDXC): confirm the trailing-space path "C:\EM10MOD\USBLIVE.ON " also matches EM10MOD/USBLIVE.ON on exFAT
async function testExfatOptIn() {
  const card64 = path.join(TMP, 'card_64g.bin');
  const r = spawnSync('node', [omEmu('emu/bin/card.mjs'), 'new', card64, '--model', 'E140', '--size', '64'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `card.mjs new 64G failed: ${r.stderr}\n${r.stdout}`);
  const onFile = path.join(TMP, 'usblive_exfat.on');
  fs.writeFileSync(onFile, 'on\n');
  const s = await openSession({
    model: 'E140',
    patch: [EDITS_ON],
    card: card64,
    cardPut: [`EM10MOD\\USBLIVE.ON=${onFile}`],
    say: () => {},
  });
  const o = wrap(s, 'exfat_optin');
  firstAppEvent(s);
  assert.equal(o.optin(), 1, 'exFAT card: sd_gate must find EM10MOD/USBLIVE.ON -> OPTIN=1');
  o.close();
  console.log('[PASS] 4. exFAT (64 GiB SDXC): sd_gate finds EM10MOD/USBLIVE.ON -> UL_OPTIN=1 (emulator-only)');
}

try {
  buildEdits();
  await testRamProbe();
  await testWithoutOptIn();
  await testWithOptIn();
  await testExfatOptIn();
  console.log('ALL feature_usb_live om-emu checks PASSED (emulator-only).');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
