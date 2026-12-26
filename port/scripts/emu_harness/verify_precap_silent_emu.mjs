#!/usr/bin/env node
/**
 * Pre-capture frame handling on the path Silent Sequential H really uses
 * (FW_SEQ_FLAGS = 0x10001, JudgeSeqAtt 0x6092E081). Emulator-only.
 *
 * om-emu takes photos without the camera's own burst code, so a normal shot in the
 * emulator never reaches these handlers. This test runs the stock MN10300 code
 * directly (TakePicContinueReq, CapBuf buffer manager, sendRecordForContinuous) on
 * a small set of made-up objects. Only recordMedia (0x60916D67) is replaced: it
 * writes down which frame it was asked to save.
 *
 *   E140_EDITS=<edits.json> node port/scripts/emu_harness/verify_precap_silent_emu.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { openSession } = await import('./e140_session.mjs');
const EDITS_JSON = process.env.E140_EDITS || path.join(ROOT, 'port/releases/v0.7.1/edits.json');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-precap-silent-'));
const edits = JSON.parse(fs.readFileSync(EDITS_JSON, 'utf8')).edits;
const hook = (a) => Buffer.from(edits.find((e) => e.addr.toLowerCase() === a).new, 'hex').readUInt32LE(0);
const CONT = hook('0x60b3b5f0'), END = hook('0x60b3a830'), TKPC = hook('0x60b3b4b0');

const s = await openSession({ model: 'E140', patch: [EDITS_JSON], say: () => {} });
const step = (t) => { const r = s.step(t); assert.equal(r.ok, true, `${t}: ${JSON.stringify(r)}`); return r; };
const hx = (a) => `0x${(a >>> 0).toString(16)}`;
const u32 = (a) => Buffer.from(step(`read:${hx(a)}:4`).hex, 'hex').readUInt32LE(0);
const u16 = (a) => u32(a) & 0xffff;
const u8 = (a) => u32(a) & 0xff;
const w = (a, hex) => step(`write:${hx(a)}=${hex}`);
const le = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b.toString('hex'); };
const w32 = (a, v) => w(a, le(v));
const call = (fn, regs, stops, frame = [0, 4]) => {
  const f = path.join(TMP, 'call.json');
  fs.writeFileSync(f, JSON.stringify({ fn: hx(fn), space: 'runtime', frame, scratch: 1024, limit: 3000000,
    regs: Object.fromEntries(Object.entries(regs).map(([k, v]) => [k, hx(v)])), ...(stops ? { stops: stops.map(hx) } : {}) }));
  const r = step(`call:@${f}`);
  assert.equal(r.end ?? r.call?.end, stops ? 'stop' : 'return', `${hx(fn)}: ${JSON.stringify(r)}`);
  return r;
};

const PC = 0xa2794800, HANDLES = 0x6223d038;
const st = () => ({ h: u16(PC + 10), fail: u8(PC + 8), gone: u32(PC + 32), committed: u32(PC + 36), holds: u32(PC + 40) });

try {
  step('wait:3000');
  // Work area from the camera's own heap, so nothing else uses it.
  const W = parseInt(call(0x60022782, { d0: 0x2000 }).regs.a0, 16);
  assert.ok(W > 0x60000000, `malloc gave ${hx(W)}`);
  for (let i = 0; i < 0x2000; i += 0x400) w(W + i, '00'.repeat(0x400));
  const SEQ = W, MGR = W + 0x400, MSG = W + 0x800, REC = W + 0x900, VT = W + 0xa00, LOG = W + 0xb00;
  w32(SEQ, 0x60b3a6ec); // CmpSqp_SequencePartsBase
  w32(SEQ + 0x248, MGR);
  w32(SEQ + 0x2a8, REC);
  w32(SEQ + 0x2a0, W + 0x1000); // RecView object, all zero
  w32(MGR + 744, VT); // take-free listener with a do-nothing method
  w32(VT + 4, 0x6082bd55); // retf [],0
  w32(0x61facdd0, SEQ);
  w32(0x61facd98, 0x10001);
  // recordMedia stub: append a1 (the frame) to LOG and return.
  // mov (LOG),d0; asl2 d0; add 4,d0 ... kept simple: LOG = next slot pointer.
  w32(LOG, LOG + 4);
  const at = le(LOG);
  // mov (LOG),a0 / mov a1,(a0) / inc4 a0 / mov a0,(LOG) / ret [d2,d3,a2,a3],60
  w(0x60916d67, `fca0${at}` + 'f01450' + `fc80${at}` + 'dff03c');
  const saved = () => { const n = (u32(LOG) - LOG - 4) / 4; return Array.from({ length: n }, (_, i) => u32(LOG + 4 + 4 * i)); };
  const reset = (commit) => {
    w32(LOG, LOG + 4);
    w32(SEQ + 0x250, 0);
    w(PC, '0101010001' + (commit ? '01' : '00') + '00' + '00' + '0000');
    w(PC + 10, '000000000000');
    for (let i = 28; i < 48; i += 4) w32(PC + i, 0);
    w(PC + 100, '03'); // half-press burst running
  };
  const frame = (id) => {
    w(HANDLES + 24 * id, '0100');
    w32(MSG + 0x1c, id);
    call(CONT, { a0: SEQ, a1: MSG });
    return u32(SEQ + 0x250);
  };
  const inUse = () => Array.from({ length: 25 }, (_, i) => i + 1).filter((i) => u16(HANDLES + 24 * i));

  // 1. Half-press held for 14 frames: nothing saved, newest 11 kept, older ones given back.
  reset(false);
  const bufs = [];
  for (let id = 1; id <= 14; id++) {
    bufs.push(frame(id));
    assert.deepEqual(saved(), [], `frame ${id} was sent to the card during the half-press`);
  }
  let v = st();
  assert.deepEqual(v, { h: 11, fail: 0, gone: 3, committed: 0, holds: 14 }, JSON.stringify(v));
  assert.equal(u32(MGR + 0x118), 0, 'silent frames are not on the taking list');
  console.log('[PASS] 14 half-press frames: 0 saved, 11 held, 3 freed');

  // 2. The single-frame handler must not save the held frame either.
  assert.equal(u32(SEQ + 0x2a8), REC);

  // 3. Full press: the 11 held frames are saved oldest first, then the new one.
  w(PC + 5, '01');
  const live = frame(15);
  assert.deepEqual(saved(), [...bufs.slice(3), live], 'full press must save 11 held + 1 new, in order');
  assert.equal(new Set(saved()).size, 12);
  const live2 = frame(16);
  assert.equal(saved().at(-1), live2);
  assert.equal(saved().length, 13);
  v = st();
  assert.equal(v.h, 0); assert.equal(v.fail, 0); assert.equal(v.committed, 11);
  console.log('[PASS] Full press: 11 held frames saved oldest first, then the live ones');

  // 4. Half-press let go: held frames are freed at the end of the burst, none saved.
  for (let id = 1; id <= 25; id++) w(HANDLES + 24 * id, '0000');
  reset(false);
  for (let id = 1; id <= 4; id++) frame(id);
  w(PC + 100, '04'); // key let go
  call(END, { a0: SEQ }, [0x6092c7d2]);
  assert.deepEqual(saved(), []);
  v = st();
  assert.equal(v.h, 0); assert.equal(v.gone, 4); assert.equal(v.fail, 0);
  assert.equal(u32(SEQ + 0x250), 0, 'freed frame must not stay the current frame');
  console.log(`[PASS] Half-press let go: 4 held frames freed, 0 saved (handles still marked: ${inUse().length})`);

  // 5. Full press just before the burst ends: take-end saves what is held.
  reset(false);
  const late = [1, 2, 3].map(frame);
  w(PC + 5, '01');
  call(END, { a0: SEQ }, [0x6092c7d2]);
  assert.deepEqual(saved(), late);
  console.log('[PASS] Full press at the end of the burst: held frames saved');

  // 6. Pre-capture off: every frame is saved, as on a stock camera.
  reset(false);
  w(PC + 2, '00');
  const stock = [5, 6, 7].map(frame);
  assert.deepEqual(saved(), stock);
  console.log('[PASS] Pre-capture off: stock behaviour (each frame saved once)');

  // 7. After letting go: saving stops once 4 frames from the press on are saved.
  const SHADOW = PC + 92, REAL_DOWN = PC + 103, LIVE = PC + 107;
  const press = (nBefore, nDown, nAfter) => {
    for (let id = 1; id <= 25; id++) w(HANDLES + 24 * id, '00000000');
    reset(false);
    w(PC + 100, '0300000000000000');
    let id = 0;
    const before = Array.from({ length: nBefore }, () => frame(++id));
    w(PC + 5, '01'); w(REAL_DOWN, '01'); w(SHADOW, '01');
    const down = Array.from({ length: nDown }, () => frame(++id));
    w(SHADOW, '00'); w(PC + 100, '04');
    const after = Array.from({ length: nAfter }, () => frame(++id));
    return { before, down, after };
  };
  let p = press(13, 1, 6); // a quick press
  assert.deepEqual(saved(), [...p.before.slice(2), ...p.down, ...p.after.slice(0, 3)], '11 held + 4 from the press on');
  assert.deepEqual(p.after.slice(3), [0, 0, 0], 'dropped frames must not stay the current frame');
  v = st();
  assert.equal(v.h, 0); assert.equal(v.fail, 0); assert.equal(u8(LIVE), 4);
  call(TKPC, { a0: SEQ }, [0x6093d9c0]);
  assert.equal(u32(SEQ + 0x2a8), 0, 'the frame-done handler must not hand over a dropped frame');
  w32(SEQ + 0x2a8, REC);
  w(PC + 12, '0000');
  call(END, { a0: SEQ }, [0x6092c7d2]);
  assert.equal(u32(SEQ + 0x2a8), REC);
  assert.equal(saved().length, 15);
  p = press(11, 9, 3); // held down for longer: all frames until letting go, none after
  assert.deepEqual(saved(), [...p.before, ...p.down]);
  console.log('[PASS] Quick press: 11 held + 4 after; long press: everything until let go, then nothing');

  // 8. The camera's own pool runs low: hold fewer frames instead of taking the last buffers.
  const POOL0 = u32(0x60537b94 + 4);
  assert.equal(u16(POOL0 + 24), 20, 'full-size picture buffers');
  const free0 = u16(POOL0 + 20);
  for (let id = 1; id <= 25; id++) w(HANDLES + 24 * id, '00000000');
  reset(false);
  for (let id = 1; id <= 6; id++) frame(id);
  assert.equal(st().h, 6);
  w(POOL0 + 20, '0200');
  for (let id = 7; id <= 9; id++) frame(id);
  v = st();
  w(POOL0 + 20, le(free0).slice(0, 4));
  assert.equal(v.h, 6); assert.equal(v.fail, 0); assert.deepEqual(saved(), []);
  console.log('[PASS] Few free picture buffers: the list stops growing');
  // 9. With an ART look the camera sets 9 of its 20 full-size buffers aside. Take real buffers from the camera's own
  // allocator, two ahead of the frame that is done, as a running burst does: it must never run out.
  const IMG = W + 0x1800, STUB = W + 0x1810;
  // Calls fn from a little code of our own, so that fn gets the frame of `call fn,[mask],size`.
  const via = (fn, regs, mask, size) => {
    w(STUB, 'f8fef4' + 'dd' + le(fn - (STUB + 3)) + Buffer.from([mask, size]).toString('hex') + 'df000c');
    return call(STUB, regs);
  };
  const alloc = () => {
    w32(IMG, 0);
    const c = via(0x603e86d4, { d0: 0, a0: IMG }, 0xf0, 48);
    return parseInt(c.regs.d0, 16) & 0xffff ? 0 : u16(IMG);
  };
  const freed = (img) => via(0x603e87e0, { d0: img }, 0, 4);
  for (const [mode, name] of [[0, 'no look'], [1, 'ART look'], [2, 'high ISO']]) {
    for (let id = 1; id <= 25; id++) w(HANDLES + 24 * id, '00'.repeat(24));
    via(0x603e92e2, { d0: mode }, 0x80, 24);
    assert.equal(u16(0xa269fc78), mode);
    reset(false);
    const img = new Map(), ids = [], total = 40; let most = 0, ran = 0;
    const take = (n) => {
      const id = Array.from({ length: 25 }, (_, i) => i + 1).find((i) => !img.has(i));
      const b = id && alloc();
      if (!b) return false;
      img.set(id, b); w(HANDLES + 24 * id, '0100' + le(b).slice(0, 4)); ids.push(id);
      return true;
    };
    let ok = take() && take();
    for (let n = 0; ok && n < total; n++) {
      ok = take(); if (!ok) break;
      const id = ids.shift();
      w32(MSG + 0x1c, id);
      call(CONT, { a0: SEQ, a1: MSG });
      ran++;
      // Buffers whose handle the patch gave back; the camera's take side then frees them.
      for (const [i, b] of [...img]) if (!ids.includes(i) && !(u16(HANDLES + 24 * i) & 1)) {
        if (u32(POOL0 + 64 + 4 * ((b & 0xff) - 1 >> 5)) >>> ((b & 0xff) - 1 & 31) & 1) freed(b);
        img.delete(i);
      }
      most = Math.max(most, st().h);
    }
    console.log(`[INFO] ${name}: ${ran} of ${total} frames before running out, up to ${most} held, fail ${st().fail}`);
    assert.ok(ok, `${name}: no free picture buffer after ${ran} frames, live view would stall`);
    assert.equal(st().fail, 0); assert.deepEqual(saved(), []);
    for (const b of img.values()) if (u32(POOL0 + 64) >>> ((b & 0xff) - 1) & 1) freed(b);
  }
  via(0x603e92e2, { d0: 0 }, 0x80, 24);
  console.log('[PASS] 40 frames of half-press with no look, an ART look and high ISO: a buffer was always free');

  // 10. Letting go of a half-press: the camera must hear "full off" before "half off".
  // Otherwise its last key event is "full off" and it stays half-pressed (play/menu dead).
  // Runs last: a direct call of the stock key sender upsets later direct calls in the emulator.
  // Post-event 0x600459C2 is replaced by: write d0 to LOG, return.
  w(0x600459c2, `fca0${at}` + '60' + '50' + `fc80${at}` + 'dfe010');
  w32(0xa272bb34, 1); // key events enabled
  const HALF_OFF = 0x02010100, FULL_OFF = 0x02010101;
  const letGo = (st_, realDown, armed = '01') => {
    w32(LOG, LOG + 4);
    w(PC + 2, armed);
    w(PC + 100, st_ + '0000' + realDown + '00');
    call(0x60116caa, { d0: HALF_OFF }, undefined, [0x80, 24]); // call 0x60116CAA,[d2],24
    return saved();
  };
  assert.deepEqual(letGo('03', '00'), [FULL_OFF, HALF_OFF], 'half-press let go');
  assert.deepEqual(letGo('03', '01'), [HALF_OFF], 'after a real full press');
  assert.deepEqual(letGo('00', '00'), [HALF_OFF], 'no pre-capture burst running');
  assert.deepEqual(letGo('03', '00', '00'), [HALF_OFF], 'pre-capture off');
  console.log('[PASS] Key order on let-go: full off, then half off; untouched in the other cases');

} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
process.exit(0);
