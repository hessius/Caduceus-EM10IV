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

export async function openSession(opts) {
  const s = await omOpenSession(opts);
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
