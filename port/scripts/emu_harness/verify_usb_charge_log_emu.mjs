#!/usr/bin/env node
/**
 * om-emu verifier for feature_usb_charge_log (--usb-charge-log, port/docs/usb_charging_log.md).
 * All results are emulator-only (om-emu has no charger chip, so I2C reads return 0xffff after timeout).
 *
 *   node port/scripts/emu_harness/verify_usb_charge_log_emu.mjs
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSession, READY_HI } from './e140_session.mjs';
const { openSession: omOpenSession } = await import(omEmu('emu/host/session.mjs'));

const ME = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(ME), '../../..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-usbchg-'));
const EDITS_ON = path.join(TMP, 'edits_on.json');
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

const STP = 0xa2682ce8;
const STP_CACHED = 0x62682ce8;
const PERM_ADDR = 0xa2715d00;
const EN_ADDR = 0xa2715d1e;
const ADC_READ_FN = 0x6005f444;
const ADC_SUSP = 0xa2715fa3;
const ADC_QCNT = 0xa2715fa2;
const MEDIA_STATUS = 0x61fa9020;
const DEVLINK_PTR = 0x61fa90a8;
const DEVLINK_OBJ = 0x622ca890;
const ST_MAGIC = 0x55434847;
const FILE_CAP = 524288;

const h = (x) => `0x${(x >>> 0).toString(16)}`;
const le32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b.toString('hex'); };
const le16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff); return b.toString('hex'); };

function buildEdits() {
  const py = `
import json, sys
sys.path.insert(0, "port/scripts")
import build_em10iv as B
cfg = B.load_cfg()
_, _, by_kind = B.check_stock_and_decode(cfg)
dec = by_kind[0x100]["dec"]
V052 = ["sharp_off", "video_rot", "xpan", "movie_log", "movie_rate", "movie_still_fx", "border", "exif_name",
        "rec_limit", "filename_us", "focus_ring", "lens_info", "ev_iso_step", "peaking_page", "nf_look",
        "del_yes", "movie_s2", "sec1_ext", "btn_fn", "selftest", "lv_bloom", "crash_log", "panapring"]
extra_on = [B.RELEASE_FLAG_MODULES[f] for f in V052 + ["usb_charge_log"]]
spec_on, _, _ = B.build_release_spec(cfg, by_kind, "usbchg-emu", "art_filter", "0.5", "full-ux", extra_on, "v2")
sec6 = int(cfg["hooks"]["sec6_end_imm"]["ext_end"], 16)
sec1 = B.sec1_ext_end_for(cfg, spec_on["modules"])
B.audit_edits_against_tails(cfg, dec, spec_on["edits"], B.cfg_allow_sites(cfg, spec_on["modules"]), sec6_ext_end=sec6, sec1_ext_end=sec1)
open(${JSON.stringify(EDITS_ON)}, "w").write(json.dumps(spec_on))
print("BUILT", len(spec_on["edits"]))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `build failed: ${r.stderr}\n${r.stdout}`);
}

function wrap(s, name) {
  const o = {
    ok(t) { const q = s.step(t); assert.ok(q.ok, `${name}: ${t}: ${q.error}`); return q; },
    do(...ts) { for (const t of ts) o.ok(t); },
    read(a, n) { return Buffer.from(o.ok(`read:${h(a)}:${n}`).hex, 'hex'); },
    u32(a) { return o.read(a, 4).readUInt32LE(0); },
    u8(a) { return o.read(a, 1)[0]; },
    writeHex(a, hex) { o.ok(`write:${h(a)}=${hex}`); },
    st() {
      const p = o.u32(STP);
      if (!p) return null;
      const b = o.read(p, 44);
      return {
        ptr: p,
        magic: b.readUInt32LE(0),
        ticks: b.readUInt32LE(4),
        seq: b.readUInt32LE(8),
        last_ms: b.readUInt32LE(12),
        last_tk: b.readUInt32LE(16),
        file_b: b.readUInt32LE(20),
        head: b.readUInt16LE(24),
        count: b.readUInt16LE(26),
        dropped: b.readUInt16LE(28),
        hdr_done: b[30],
        capped: b[31],
        skip_wr: b.readUInt32LE(32),
        wr_ok: b.readUInt32LE(36),
        open_fail: b.readUInt32LE(40),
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

// 1. RAM write-probe on 0xa2682ce8 / 0x62682ce8 on stock firmware (AGENTS.md Rule 7)
async function testRamProbe() {
  const s = await openSession({ model: 'E140', say: () => {} });
  const o = wrap(s, 'ram_probe');
  assert.equal(o.u32(STP), 0, '0xa2682ce8 must start 0 at boot');
  assert.equal(o.u32(STP_CACHED), 0, '0x62682ce8 must start 0 at boot');
  const sentinel = 0x5a3c96e1;
  o.writeHex(STP, le32(sentinel));
  for (const step of ['wait:1500', 'info', 'wait:500', 'menu', 'wait:500', 'menu', 'wait:500', 's1', 'wait:400', 's2', 'wait:600', 'play', 'wait:500']) {
    o.ok(step);
    assert.equal(o.u32(STP), sentinel, `0xa2682ce8 overwritten after ${step}`);
    assert.equal(o.u32(STP_CACHED), sentinel, `0x62682ce8 overwritten after ${step}`);
  }
  o.close();
  console.log('[PASS] 1. RAM write-probe: 0xa2682ce8 (and cached 0x62682ce8) starts 0 and untouched across LV/menu/S1/S2/play (emulator-only)');
}

// 2. Section 0 gate closed before READY, live BCHK_MAIN ticks, silent chip 0xffff, en=0/1, rate limit, USB Storage & MTP buffering
async function testLiveAndUsbSafety() {
  const seed = path.join(TMP, 'seed.txt');
  fs.writeFileSync(seed, 'ok\n');
  // Open WITHOUT READY first to prove the Section 0 gate stays closed during boot
  const s = await omOpenSession({
    model: 'E140',
    patch: [EDITS_ON],
    card: makeCard('live'),
    cardPut: [`EM10MOD\\SEED.TXT=${seed}`],
    say: () => {},
  });
  const o = wrap(s, 'live');
  // Boot finished, READY bit 8 still 0 -> gate must stay closed even if ticks pass
  o.do('wait:2500');
  assert.equal(o.u32(STP), 0, 'Section 0 gate must stay closed while READY bit 8 == 0');

  // Now open READY bit 8 (as USRSTART5 wait(9) does on camera)
  o.writeHex(READY_HI, '01');
  const enBoot = o.u8(EN_ADDR);
  // Wait for first sample tick (note: if en==1, 0x60060b88 waits up to 3000 ms for silent chip)
  o.do('wait:5000');
  let st = o.st();
  assert.ok(st && st.magic === ST_MAGIC, `state allocated after READY (got ${JSON.stringify(st)})`);
  assert.ok(st.ticks >= 1 && st.seq === 1, `first sample taken: ${JSON.stringify(st)}`);
  assert.equal(st.count, 0, 'first sample flushed immediately to card');
  assert.equal(st.wr_ok, 1, 'one sample line written');
  assert.equal(o.u8(PERM_ADDR), 0, '0xa2715d00 permission untouched');

  // Rate limit check: wait 3 s (< 10 s) -> ticks advance, seq MUST NOT advance
  const ticksBefore = st.ticks;
  o.do('wait:3500');
  st = o.st();
  assert.ok(st.ticks > ticksBefore, `BCHK_MAIN kept ticking (${ticksBefore} -> ${st.ticks})`);
  assert.equal(st.seq, 1, `rate limit held (<10 s): seq stayed 1, got ${st.seq}`);

  // Helper: advance lab clock in 1 s steps until seq advances and the sample is flushed (handles 3 s silent-chip I2C timeout cleanly)
  function waitSampleFlushed(prevSeq, maxSec = 20) {
    for (let i = 0; i < maxSec; i++) {
      o.do('wait:1000');
      const cur = o.st();
      if (cur && cur.seq > prevSeq && cur.count === 0) return cur;
    }
    return o.st();
  }

  // Force en=1 and wait for next sample -> proves full 0x60061426 -> 0x60061324 -> 0x600607fd -> usbchg_tick ->
  // 0x6005f444(1) + 0x60060b88(2, 0x14, 19) chain returns cleanly when the charger chip doesn't answer.
  // (Stub 0x6005fc14 -> ret [],4 in emu RAM only because stock 0x6005fc6d divides by unemulated S-CPU ADC ch 6 == 0.)
  o.writeHex(0x6005fc14, 'df0004');
  o.writeHex(EN_ADDR, '01');
  st = waitSampleFlushed(st.seq);
  assert.ok(st.seq >= 2, `en=1 sample taken (seq=${st.seq})`);
  assert.equal(st.count, 0, 'en=1 sample flushed to card');
  assert.equal(o.u8(PERM_ADDR), 0, '0xa2715d00 still 0 after en=1 sample');

  // Verify vbat column records live 0x6005f444(1) return value (stub 0x6005f444 -> mov 0x0356,d0; ret [d2,d3,a2,a3],60)
  // and that ADC suspend guard (0xa2715fa3=1) skips the call (vbat=ffff) without hanging.
  const origAdc = o.read(ADC_READ_FN, 6).toString('hex');
  o.writeHex(ADC_READ_FN, '2c5603dff03c'); // mov 0x0356,d0; ret [d2,d3,a2,a3],60
  const seqBeforeVbat = st.seq;
  st = waitSampleFlushed(seqBeforeVbat);
  assert.ok(st.seq > seqBeforeVbat, `vbat stubbed sample taken (seq=${st.seq})`);
  assert.equal(st.count, 0, 'vbat stubbed sample flushed');

  // ADC suspend guard: 0xa2715fa3 = 1 must skip 0x6005f444(1) and log vbat=ffff
  o.writeHex(ADC_SUSP, '01');
  const seqBeforeSusp = st.seq;
  st = waitSampleFlushed(seqBeforeSusp);
  assert.ok(st.seq > seqBeforeSusp, `ADC-suspended sample taken (seq=${st.seq})`);
  assert.equal(st.count, 0, 'ADC-suspended sample flushed');
  o.writeHex(ADC_SUSP, '00');
  o.writeHex(ADC_READ_FN, origAdc);

  // Force en=0 and wait for next sample -> proves en=0 skips vbat + I2C (vbat=ffff, if=0) and still logs RAM state
  o.writeHex(EN_ADDR, '00');
  const seqBeforeEn0 = st.seq;
  st = waitSampleFlushed(seqBeforeEn0);
  assert.ok(st.seq > seqBeforeEn0, `en=0 sample taken (seq=${st.seq})`);
  assert.equal(st.count, 0, 'en=0 sample flushed');

  const logBeforeUsb = o.cardText('EM10MOD\\USBCHG.TXT', path.join(TMP, 'log_before_usb.txt'));
  const linesBeforeUsb = logBeforeUsb.trim().split(/\r?\n/);
  assert.ok(linesBeforeUsb[0].startsWith('# usbchg v2 '), `header ok: ${linesBeforeUsb[0]}`);
  const dataLines = linesBeforeUsb.filter((l) => !l.startsWith('#')).map((l) => l.split(' '));
  for (const cols of dataLines) assert.equal(cols.length, 27, `27 columns in sample line: ${cols.join(' ')}`);
  // Columns: 0:ms 1:ticks 2:ca 3:usb 4:bat 5:vbat 6:tmp 7:perm 8:en 9:chg 10:src 11:st 12:sub 13:dp 14:db 15:if 16..26:regs
  const sampleRealEn1 = dataLines.find((c) => c[8] === '1' && c[5] === '0000');
  const sampleStubVbat = dataLines.find((c) => c[8] === '1' && c[5] === '0356');
  const sampleSuspVbat = dataLines.find((c) => c[8] === '1' && c[5] === 'ffff');
  const sampleEn0 = dataLines.find((c) => c[8] === '0');
  assert.ok(sampleRealEn1, `expected unstubbed en=1 line with vbat=0000 in:\n${logBeforeUsb}`);
  assert.ok(sampleStubVbat, `expected stubbed en=1 line with vbat=0356 in:\n${logBeforeUsb}`);
  assert.ok(sampleSuspVbat, `expected ADC-suspended en=1 line with vbat=ffff in:\n${logBeforeUsb}`);
  assert.ok(sampleEn0, `expected en=0 line in:\n${logBeforeUsb}`);
  assert.equal(sampleRealEn1[15], '2', `en=1 on silent chip must set if=2 (timeout/abort), got ${sampleRealEn1[15]}`);
  assert.equal(sampleRealEn1[16], 'ffff', `reg 0x14 must be ffff on silent chip, got ${sampleRealEn1[16]}`);
  assert.equal(sampleEn0[5], 'ffff', `en=0 must skip vbat (ffff), got ${sampleEn0[5]}`);
  assert.equal(sampleEn0[15], '0', `en=0 must skip I2C (if=0), got ${sampleEn0[15]}`);

  // Simulate USB Storage (Spara): DevLink proto=0, unmounted=1, MEDIA_STATUS=0
  const sub = DEVLINK_OBJ + 16;
  o.writeHex(DEVLINK_PTR, le32(DEVLINK_OBJ));
  o.writeHex(sub + 26, le16(0));       // proto = 0 (Storage)
  o.writeHex(sub + 32, le32(1));       // isConnected = 1
  o.writeHex(sub + 36, le32(1));       // unmounted = 1
  o.writeHex(sub + 44, le16(0));       // trans = 0
  o.writeHex(sub + 52, le16(0));       // fsm = 0
  o.writeHex(sub + 60, le32(1));       // Mount_USB_Strage = 1
  o.writeHex(sub + 84, le32(1));       // drv_active = 1
  o.writeHex(MEDIA_STATUS, le32(0));   // SD unmounted

  const wrBeforeUsb = st.wr_ok;
  o.do('wait:11000');
  st = o.st();
  assert.equal(st.wr_ok, wrBeforeUsb, 'Storage mode MUST NOT write to card');
  assert.ok(st.skip_wr >= 1, `Storage mode skipped writes (skip_wr=${st.skip_wr})`);
  assert.equal(st.count, 1, `Storage sample buffered in RAM ring (count=${st.count})`);

  // Simulate USB MTP with MEDIA_STATUS still 0xf000 (proves DevLink check alone blocks MTP!)
  o.writeHex(MEDIA_STATUS, le32(0xf000));
  o.writeHex(sub + 26, le16(4));       // proto = 4 (MTP)
  o.writeHex(sub + 36, le32(0));       // unmounted = 0
  o.writeHex(sub + 60, le32(0));       // Mount_USB_Strage = 0
  o.do('wait:11000');
  st = o.st();
  assert.equal(st.wr_ok, wrBeforeUsb, 'MTP mode MUST NOT write to card even when MEDIA_STATUS == 0xf000');
  assert.equal(st.count, 2, `MTP sample also buffered in RAM ring (count=${st.count})`);

  // Confirm USBCHG.TXT on card is still byte-identical to before USB session
  const logDuringUsb = o.cardText('EM10MOD\\USBCHG.TXT', path.join(TMP, 'log_during_usb.txt'));
  assert.equal(logDuringUsb, logBeforeUsb, 'USBCHG.TXT must be completely untouched during Storage and MTP');

  // Now simulate USB disconnect + remount (all DevLink fields back to idle, MEDIA_STATUS == 0xf000)
  o.writeHex(sub + 26, le16(0xffff));
  o.writeHex(sub + 32, le32(0));
  o.writeHex(sub + 36, le32(0));
  o.writeHex(sub + 44, le16(0));
  o.writeHex(sub + 52, le16(0));
  o.writeHex(sub + 60, le32(0));
  o.writeHex(sub + 84, le32(0));
  o.writeHex(MEDIA_STATUS, le32(0xf000));

  o.do('wait:2000');
  st = o.st();
  assert.equal(st.count, 0, `buffered Storage/MTP samples flushed after disconnect (count=${st.count})`);
  assert.equal(st.wr_ok, wrBeforeUsb + 2, 'exactly 2 buffered lines flushed');
  const logAfterUsb = o.cardText('EM10MOD\\USBCHG.TXT', path.join(TMP, 'log_after_usb.txt'));
  const linesAfter = logAfterUsb.trim().split(/\r?\n/);
  const stoLine = linesAfter[linesAfter.length - 2].split(' ');
  const mtpLine = linesAfter[linesAfter.length - 1].split(' ');
  assert.equal(stoLine[13], '0000', `Storage line recorded dp=0000: ${stoLine.join(' ')}`);
  assert.notEqual(stoLine[14], '00', `Storage line recorded db!=00: ${stoLine.join(' ')}`);
  assert.equal(mtpLine[13], '0004', `MTP line recorded dp=0004: ${mtpLine.join(' ')}`);
  assert.notEqual(mtpLine[14], '00', `MTP line recorded db!=00: ${mtpLine.join(' ')}`);

  o.close();
  console.log(`[PASS] 2. Live BCHK_MAIN + vbat + silent chip (enBoot=${enBoot}): gate closed pre-READY, en=1 reads vbat via 0x6005f444(1) (0000 live, 0356 stubbed, ffff when PER_ADCONV suspended) & I2C timeout returns cleanly (if=2, ffff), en=0 skips vbat+I2C (if=0), rate-limited >=10s, Storage+MTP buffered in RAM and flushed post-disconnect (emulator-only)`);
}

// 3. Missing EM10MOD folder: silent stock behaviour
async function testMissingFolder() {
  const s = await openSession({ model: 'E140', patch: [EDITS_ON], card: makeCard('nofolder'), say: () => {} });
  const o = wrap(s, 'no_folder');
  o.do('wait:5000');
  const st = o.st();
  assert.ok(st && st.magic === ST_MAGIC && st.seq >= 1, `sampled without folder: ${JSON.stringify(st)}`);
  assert.ok(st.open_fail >= 1 && st.wr_ok === 0, `fopen failed silently: ${JSON.stringify(st)}`);
  const files = (o.ok('card-ls').card ?? []).map((f) => f.path);
  assert.equal(files.some((p) => /USBCHG/i.test(p)), false, `no USBCHG.TXT created: ${files}`);
  o.close();
  console.log('[PASS] 3. Missing EM10MOD/ folder: silent stock behaviour, open_fail counted, no crash (emulator-only)');
}

// 4. File size cap (512 KiB): a full file is left alone; the row that crosses the cap is followed by one marker, once
async function testFileCap() {
  const near = path.join(TMP, 'near_usbchg.txt');
  fs.writeFileSync(near, Buffer.alloc(FILE_CAP - 200, 0x41));   // header (~115 B) + the first row (~120 B) cross the cap
  const card = makeCard('cap_near');
  let size = 0;
  for (const boot of [1, 2]) {
    const s1 = await openSession({
      model: 'E140', patch: [EDITS_ON], card, ...(boot === 1 ? { cardPut: [`EM10MOD\\USBCHG.TXT=${near}`] } : {}), say: () => {},
    });
    const o1 = wrap(s1, `file_cap_near_${boot}`);
    o1.do('wait:16000');   // more than one 10 s sample
    const st1 = o1.st();
    assert.equal(st1.capped, 1, `boot ${boot}: capped`);
    assert.equal(st1.wr_ok, boot === 1 ? 1 : 0, `boot ${boot}: rows written`);
    const t = o1.cardText('EM10MOD\\USBCHG.TXT', path.join(TMP, `near_out_${boot}.txt`));
    assert.equal(t.split('# FULL: 512 KiB reached').length - 1, 1, `boot ${boot}: exactly one marker`);
    assert.match(t, /[0-9a-f]{4}\r\n# FULL: 512 KiB reached, nothing more is logged\. Delete this file to start again\.\r\n$/, `boot ${boot}: marker follows the last row`);
    if (boot === 1) size = t.length; else assert.equal(t.length, size, 'boot 2 adds nothing');
    o1.close();
  }

  const full = path.join(TMP, 'full_usbchg.txt');
  fs.writeFileSync(full, Buffer.alloc(FILE_CAP, 0x41));
  const s = await openSession({
    model: 'E140',
    patch: [EDITS_ON],
    card: makeCard('cap'),
    cardPut: [`EM10MOD\\USBCHG.TXT=${full}`],
    say: () => {},
  });
  const o = wrap(s, 'file_cap');
  o.do('wait:5000');
  const st = o.st();
  assert.ok(st && st.capped === 1, `capped flag set at 512 KiB: ${JSON.stringify(st)}`);
  assert.equal(st.wr_ok, 0, 'zero writes past the cap');
  const gotPath = path.join(TMP, 'capped_out.txt');
  o.ok(`card-get:EM10MOD\\USBCHG.TXT=${gotPath}`);
  assert.equal(fs.statSync(gotPath).size, FILE_CAP, 'file size unchanged');
  o.close();
  console.log('[PASS] 4. File size cap: one marker line after the row that crosses 512 KiB, none on the next boot, a full file is untouched (emulator-only)');
}

try {
  buildEdits();
  await testRamProbe();
  await testLiveAndUsbSafety();
  await testMissingFolder();
  await testFileCap();
  console.log('ALL feature_usb_charge_log om-emu checks PASSED (emulator-only).');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
