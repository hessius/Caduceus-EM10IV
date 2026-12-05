#!/usr/bin/env node
/**
 * Reproducible E140 gamma-selector probe for Tier -1 base-curve work.
 *
 * Confirmed ABI:
 *   gamma_select 0x603bb8fd  frame [d2,d3,a2,a3],28 -> mask 0xf0
 *   row picker   0x603bb8a6  frame [d2,d3],8       -> mask 0xc0
 *
 * Usage:
 *   node .../probe_gamma_select.mjs            # scratch context (1838)=257
 *   node .../probe_gamma_select.mjs --rows     # row-picker sweep
 */
import path from 'node:path';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
const TABLE = 0x6052EA10;
const rows = process.argv.includes('--rows');

const s = await openSession({ model: 'E140', say: () => {} });
try {
  await s.step('wait:600');
  if (rows) {
    console.log('row  ptr');
    for (const row of [0, 1, 2, 3, 4, 5, 6, 7, 8, 48, 49, 50, 51, 52]) {
      const r = s.input({
        type: 'debug', op: 'call', fn: 0x603bb8a6, frame: [0xc0, 8],
        regs: { a0: TABLE + 32 * row, d1: 0, d0: 0 },
        scratch: 0x100,
      });
      console.log(`${String(row).padStart(3)}  ${r.debug?.ok ? r.debug.regs.a0 : 'ERR ' + r.debug?.error?.message?.slice(0, 80)}`);
    }
  } else {
    const r = s.input({
      type: 'debug', op: 'call', fn: 0x603bb8fd, frame: [0xf0, 28],
      regs: { a0: 'scratch', a1: 'scratch+0x800', d0: 'scratch+0x900', d1: 'scratch+0x904' },
      mem: [
        ['scratch', '00'.repeat(0x1000)],
        ['scratch+1838', '0101'],
      ],
      read: [['scratch+0x800', 4], ['scratch+0x900', 4]],
      scratch: 0x1200,
    });
    if (!r.debug?.ok) throw new Error(JSON.stringify(r.debug?.error));
    const p0 = Buffer.from(r.debug.reads[0].hex, 'hex').readUInt32LE(0);
    const p1 = Buffer.from(r.debug.reads[1].hex, 'hex').readUInt32LE(0);
    console.log(`gamma_select scratch context: d0=${r.debug.regs.d0} out0=${p0.toString(16)} out1=${p1.toString(16)}`);
  }
} finally {
  try { s.close(); } catch {}
}
