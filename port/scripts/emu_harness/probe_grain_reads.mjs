#!/usr/bin/env node
/**
 * Probe which shot path reads an E140 grain/bloom table.
 *
 * Usage:
 *   node probe_grain_reads.mjs [--addr 0x604ed5fe] [--tokens wait:900,s1]
 *
 * The default is the two-pass grain gain table. The script arms a read breakpoint,
 * runs the tokens, and prints each hit's PC and key registers. A zero-hit run means
 * the selected mode never reaches that table.
 */
import path from 'node:path';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));

const args = process.argv.slice(2);
let addr = 0x604ed5fe;
let tokens = ['wait:900', 's1'];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--addr') addr = Number(args[++i]);
  else if (args[i] === '--tokens') tokens = args[++i].split(',');
}

const hits = [];
const s = await openSession({
  model: 'E140',
  say: () => {},
  atStop: (rec) => {
    const r = rec.stopped?.regs ?? {};
    hits.push({ pc: r.pc, d0: r.d0, d1: r.d1, a0: r.a0, a1: r.a1 });
    return 'resume';
  },
});
try {
  for (const t of ['wait:900', `break:mem:0x${addr.toString(16)}:8:r`, ...tokens]) {
    const r = s.step(t);
    if (!r.ok) throw new Error(`${t}: ${r.error}`);
  }
} finally {
  try { s.close(); } catch {}
}
console.log(`table 0x${addr.toString(16)} hits ${hits.length}`);
for (const h of hits.slice(0, 20)) console.log(JSON.stringify(h));
