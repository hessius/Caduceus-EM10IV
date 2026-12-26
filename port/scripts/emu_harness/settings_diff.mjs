/**
 * Full camera settings snapshot & diff helper for E140 in om-emu (Phase 1, emulator-only).
 *
 * Calls the lightweight direct sid getter (0x602dae6e, frame [0, 4]) across every sid in
 * the MySet table (0x604af516, 1,198 u16 entries) and optionally extra sids (~35 ms total),
 * so tests can assert that an action (e.g. MySet recall) only changes the expected sids.
 */
import assert from 'node:assert/strict';

export const DIRECT_SID_GETTER = 0x602dae6e;
export const MYSET_SID_TABLE = 0x604af516;
export const MYSET_SID_COUNT = 1198;
export const BTN_FN_SIDS = [47, 48, 49, 51, 53, 54, 55, 56, 158, 571, 572, 573, 1266, 1267, 1269, 1271];

/** Read the unique u16 sid list from E140's MySet table plus button-function sids. */
export function readMysetSids(s, extraSids = BTN_FN_SIDS) {
  const bytes = MYSET_SID_COUNT * 2;
  const r = s.step(`read:0x${MYSET_SID_TABLE.toString(16)}:${bytes}`);
  assert.equal(r.ok, true, `read MySet sid table failed: ${r.error}`);
  const buf = Buffer.from(r.hex, 'hex');
  const set = new Set(extraSids);
  for (let i = 0; i < MYSET_SID_COUNT; i++) {
    set.add(buf.readUInt16LE(i * 2));
  }
  return [...set].sort((a, b) => a - b);
}

/** Snapshot { [sid]: u16 } for every sid in `sids` via 0x602dae6e. */
export function snapshotSettings(s, sids) {
  const out = new Map();
  for (const sid of sids) {
    const r = s.input({
      type: 'debug',
      op: 'call',
      fn: DIRECT_SID_GETTER,
      regs: { d0: sid },
      frame: [0, 4],
      limit: 200000,
    });
    assert.ok(r.debug?.ok, `sid getter 0x602dae6e failed for sid ${sid}`);
    out.set(sid, parseInt(r.debug.regs.d0, 16) & 0xffff);
  }
  return out;
}

/**
 * Compare two snapshots from snapshotSettings().
 * Returns { changed: [{sid, before, after}], unexpected: [{sid, before, after}] }.
 */
export function diffSettings(before, after, allowedSids = []) {
  const allow = new Set(allowedSids);
  const changed = [];
  const unexpected = [];
  for (const [sid, bVal] of before.entries()) {
    const aVal = after.get(sid);
    if (aVal !== bVal) {
      const entry = { sid, before: bVal, after: aVal };
      changed.push(entry);
      if (!allow.has(sid)) unexpected.push(entry);
    }
  }
  return { changed, unexpected };
}
