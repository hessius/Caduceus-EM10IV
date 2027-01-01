/**
 * om-emu openSession() for E140 with section 9 marked READY (emulator-only).
 *
 * om-emu runs the section copies (COPIED 0xa272e474 = 0x1ff) but of the stock wait_section_loaded calls only
 * wait(1) takes effect there: READY 0xa272e470 stays 0x00000001. The section gates test READY bit 8
 * (byte 0xa272e471 bit 0), so without this every gate would stay closed. On the camera USRSTART5 calls
 * wait(9) during boot (analysis/guess). Boot code run inside openSession still sees the gates closed.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { omEmu } from './om_emu.mjs';

const omSession = await import(pathToFileURL(omEmu('emu/host/session.mjs')).href);
const omOpenSession = omSession.openSession;

export const {
  PRESS_MS,
  HOLD_MS,
  SETTLE_MS,
  DIAL_MAX,
  READ_MAX,
  HITS_PER_STEP,
  STACK_WORDS,
  DUMP_MAX,
  OSD_FAIL_BODIES,
  TokenError,
  SessionRefused,
  validateLang,
  CPU2_CHOICES,
  CAMAPP_CHOICES,
  PLAY_NATIVE_CHOICES,
  validateCpu2,
  validateCamapp,
  validatePlayNative,
  splitScript,
  CALL_FILE_KEYS,
  EXIF_FIELDS,
  parseToken,
  callFileRequest,
  WAIT_SLICE_MS,
  stepInputs,
  expectFails,
  exifFields,
} = omSession;

export const READY_HI = 0xa272e471;
export const READY_WORD = 0xa272e470;

// The camera application's state word (0x5100 = live view), as the tests write it. The object is made anew at each change
// of screen group, so its place depends on the om-emu version. The wrapper puts in the real address, from the
// application's own pointers (port/docs/usb_charging_phase2.md 5.1).
const CA_STATE = '0x61bfe2cc', CA_MANAGER = 0x6233a3a0;

export async function openSession(opts) {
  const s = await omOpenSession(opts);
  // om-emu since 2026-12-26 lists an arrival twice where one of its own pass-through hooks sits on the traced address:
  // {kind: 'hook'}, then {kind: 'pc'}. Keep the second.
  const step = s.step.bind(s);
  const word = (a) => { const r = step(`read:0x${a.toString(16)}:4`); assert.equal(r.ok, true, r.error); return Buffer.from(r.hex, 'hex').readUInt32LE(0); };
  const stateAddr = () => {
    const object = word(word(CA_MANAGER) + 76);
    assert.ok(object, 'no screen group is active');
    return object + 172;
  };
  s.caStateMoved = () => stateAddr() !== Number(CA_STATE);   // true: code that reads the fixed address reads something else
  s.step = (token, ...a) => {
    if (opts.model === 'E140' && typeof token === 'string' && token.includes(CA_STATE)) {
      token = token.replace(CA_STATE, `0x${stateAddr().toString(16)}`);
    }
    const r = step(token, ...a);
    if (r.hits) r.hits = r.hits.filter((h, i, l) => !(h.kind === 'hook' && l[i + 1]?.kind === 'pc' && l[i + 1].pc === h.pc && l[i + 1].regs.insns === h.regs.insns));
    return r;
  };
  if (opts.model === 'E140') {
    const r = s.step(`write:0x${READY_WORD.toString(16)}=ff01`);
    assert.equal(r.ok, true, `mark sections 1..9 READY: ${r.error}`);
  }
  return s;
}

/**
 * One app event after READY is set, for tests that need the looks already loaded (emulator-only).
 *
 * om-emu's boot-time app events run inside openSession, while every gate is still closed, so sd_gate has not run and
 * P is not allocated when openSession returns. A half-press raises the app event again. On the camera the order of
 * wait(9) and the first app event is not known (port/docs/load_order_check.md section 6).
 */
export function firstAppEvent(s) {
  for (const t of ['s1', 'wait:400']) assert.equal(s.step(t).ok, true, `first app event ${t}`);
}
