#!/usr/bin/env node
/**
 * om-emu verifier for feature_rs_probe (#123 camera probe, build flag --rs-probe). All results emulator-only.
 *
 * om-emu does not run the still-release prep (no hits at 0x602ac09c in an S2 capture), so this drives the
 * hooked call site directly: a debug call into 0x602ac09c with entry = the site 0x602ac1c2 and a stop at the
 * rs_flg store 0x602ac1c9, d0 = flags, a0 = shooting state 0x6223d2dc, with the state bytes, the capture Tv
 * and sid 24 (prop 0xc011) poked per case (restored after each call).
 *
 * Checks:
 *   1. Bytes: site 0x602ac1c2 (stock `dd3ea000000008`) -> section gate -> rs_e in 0x6122bc40..0x6122c000;
 *      the gate's closed path replays `call 0x602b6200,[],8` and resumes 0x602ac1c9.
 *   2. Case matrix, stock vs patched (gate open): d0 = stock everywhere except the probe case
 *      (M = sid 24 6, Tv 3072, single, strobe off, not silent, no fpn), where it is 1.
 *   3. Gate closed (COPIED bit 8 cleared): every case = stock.
 *   4. d2/d3/a2/a3/sp equal stock in every run; a0 = 0x6223d2dc at the resume.
 *
 * E140_EDITS: verify a given edits.json (default: build caduceus_both_full_ux_rs_probe).
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(omEmu('emu/host/session.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-rsprobe-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'rs_probe.json');
const FN = 0x602ac09c, SITE = 0x602ac1c2, RESUME = 0x602ac1c9;
const S = 0x6223d2dc, CTX_PTR = 0x6223d2d4;
const D96A = 0x6223d96a, CONT = 0x6223d97d, SMODE = 0x6223daaa, FPN = 0x6223d95e, STB = 0x6223d986;
const COPIED_HI = 0xa272e475;
const REG = (key) => 0xa26ffa88 + (key >> 4) * 8;   // om-emu prop registry entry {count<<16|key, data}
const hex = (n) => `0x${(n >>> 0).toString(16)}`;
const b8 = (v) => (v & 0xff).toString(16).padStart(2, '0');
const h16 = (v) => { const b = Buffer.alloc(2); b.writeInt16LE(v); return b.toString('hex'); };
const h32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b.toString('hex'); };

if (!process.env.E140_EDITS) {
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux_rs_probe'], version='0.5', film_entry='both')
json.dump(spec, open(${JSON.stringify(EDITS)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
}
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const code = spec.edits.find((e) => /feature_rs_probe rs_e/.test(e.why || ''));
assert.ok(code, 'missing feature_rs_probe code edit');
const codeAt = Number(code.addr);
assert.ok(codeAt >= 0x6122bc40 && codeAt + code.new.length / 2 <= 0x6122c000, 'code outside the #123 window');
const site = spec.edits.find((e) => Number(e.addr) === SITE);
assert.ok(site && site.expect === 'dd3ea000000008' && site.new.endsWith('cbcb'), 'site edit missing or not stock-expecting');
const gate = Number(/section gate (0x[0-9a-f]+)/.exec(site.why)?.[1]);
const gateEdit = spec.edits.find((e) => Number(e.addr) === gate);
assert.ok(gateEdit?.new.startsWith('fe0275e472a201'), 'section gate missing');
console.log(`[PASS] bytes: site ${hex(SITE)} -> gate ${hex(gate)} (${gateEdit.new.length / 2} B) -> rs_e ${code.addr} (${code.new.length / 2} B)`);

// [label, flags d0, d96a, continue_mode, shutter_mode, fpn, stb, Tv, sid 24]
const M = 6, T4000 = 3072;
const CASES = [
  ['M 1/4000 single', 0, 0, 0, 0, 0, 0, T4000, M],
  ['M 1/4000 anti-shock', 0, 0, 0, 1, 0, 0, T4000, M],
  ['M 1/3200', 0, 0, 0, 0, 0, 0, 2986, M],
  ['M 1/5000', 0, 0, 0, 0, 0, 0, 3157, M],
  ['M 1/8000', 0, 0, 0, 0, 0, 0, 3328, M],
  ['M bulb', 0, 0, 0, 0, 0, 0, -32768, M],
  ['P 1/4000', 0, 0, 0, 0, 0, 0, T4000, 3],
  ['A 1/4000', 0, 0, 0, 0, 0, 0, T4000, 4],
  ['S 1/4000', 0, 0, 0, 0, 0, 0, T4000, 5],
  ['iAuto 1/4000', 0, 0, 0, 0, 0, 0, T4000, 7],
  ['M 1/4000 sequential', 0, 0, 1, 0, 0, 0, T4000, M],
  ['M 1/4000 strobe', 0, 0, 0, 0, 0, 1, T4000, M],
  ['M 1/4000 fpn', 0, 0, 0, 0, 1, 0, T4000, M],
  ['M 1/4000 silent', 0, 0, 0, 2, 0, 0, T4000, M],
  ['M 1/4000 silent fpn', 0, 0, 0, 2, 1, 0, T4000, M],
  ['M 1/4000 continue_mode 4', 0, 0, 4, 0, 0, 0, T4000, M],
  ['M 1/4000 d96a+flags 0x20', 0x20, 1, 0, 0, 0, 0, T4000, M],
];
const PROBE = new Set(['M 1/4000 single', 'M 1/4000 anti-shock']);

function runCase(s, c, closed, ctx) {
  const [, flags, d96a, cont, smode, fpn, stb, tv, mode] = c;
  const blk = Buffer.alloc(0x80, 0);                     // scratch = fake ctx: +60 -> scratch+0x40 (exposure, +6 = Tv)
  const mem = [
    ['scratch', blk.toString('hex')],
    ['scratch+0x46', h16(tv)],
    [hex(D96A), b8(d96a)], [hex(CONT), b8(cont)], [hex(SMODE), b8(smode)], [hex(FPN), h16(fpn)],
    [hex(STB), b8(stb)], [hex(ctx.modeData), b8(mode)],
  ];
  // pointers into the harness scratch are filled in by call() (SCR0 / SCR40 = its address / +0x40)
  mem.push(['scratch+0x3c', 'SCR40']);
  mem.push([hex(CTX_PTR), 'SCR0']);
  if (closed) mem.push([hex(COPIED_HI), b8(parseInt(ctx.copied, 16) & 0xfe)]);
  return { flags, mem };
}

function call(s, c, closed, ctx) {
  const { flags, mem } = runCase(s, c, closed, ctx);
  const scr = ctx.scratch;
  const fixed = mem.map(([a, v]) => [a, v === 'SCR40' ? h32(scr + 0x40) : v === 'SCR0' ? h32(scr) : v]);
  const r = s.input({
    type: 'debug', op: 'call', fn: FN, entry: SITE, stops: [RESUME],
    regs: { d0: flags, a0: S, a1: 0x0badf00d, d1: 0x11223344, d2: 0x55667788, d3: 0x99aabbcc, a2: 0x0cafe000, a3: 0x0dead000 },
    mem: fixed, restore: true, scratch: 0x100,
  });
  assert.equal(r.debug?.ok, true, `${c[0]}: ${r.debug?.error?.message || JSON.stringify(r.debug).slice(0, 300)}`);
  assert.equal(r.debug.end, 'stop', `${c[0]}: did not reach the rs_flg store`);
  assert.equal(parseInt(r.debug.regs.pc, 16), RESUME, `${c[0]}: stopped at ${r.debug.regs.pc}`);
  return { v: parseInt(r.debug.regs.d0, 16), regs: r.debug.regs };
}

async function matrix(patch, label) {
  const s = await openSession({ model: 'E140', patch, say: () => {} });
  try {
    assert.equal(s.step('wait:600').ok, true);
    const copied = s.step(`read:${hex(COPIED_HI)}:1`).hex;
    const ent = Buffer.from(s.step(`read:${hex(REG(0xc011))}:8`).hex, 'hex');
    assert.equal(ent.readUInt32LE(0) & 0xffff, 0xc011, `${label}: prop registry entry for 0xc011 not found`);
    const modeData = ent.readUInt32LE(4);
    const mode0 = s.step('setting:24').setting.value;
    // probe the harness scratch address once (a call that only reads it back)
    const p = s.input({ type: 'debug', op: 'call', fn: 0x6005e96f, regs: { d0: 0xc011, d1: 0, a0: 0 }, scratch: 0x100 });
    assert.equal(p.debug?.ok, true, `${label}: prop_getter call failed`);
    assert.equal(parseInt(p.debug.regs.d0, 16) & 0xff, mode0, `${label}: prop_getter(0xc011) != setting:24`);
    const scratch = Number(p.debug.scratch?.addr ?? p.debug.scratch);
    assert.ok(Number.isFinite(scratch) && scratch > 0, `${label}: harness scratch address unknown: ${JSON.stringify(p.debug.scratch)}`);
    const ctx = { copied, modeData, scratch };
    const open = CASES.map((c) => call(s, c, false, ctx));
    const closed = patch.length ? CASES.map((c) => call(s, c, true, ctx)) : null;
    assert.equal(s.step(`read:${hex(COPIED_HI)}:1`).hex, copied, `${label}: COPIED not restored`);
    assert.equal(s.step('setting:24').setting.value, mode0, `${label}: sid 24 not restored`);
    const sum = s.close();
    assert.equal(sum.ok, true, `${label}: session errors ${JSON.stringify(sum.errors)}`);
    return { open, closed };
  } catch (e) {
    try { s.close(); } catch {}
    throw e;
  }
}

try {
  const stock = await matrix([], 'stock');
  // the stock decider itself, as read in hybrid_shutter_research.md 1.3
  const sv = Object.fromEntries(CASES.map((c, i) => [c[0], stock.open[i].v]));
  for (const k of ['M 1/4000 silent', 'M 1/4000 continue_mode 4', 'M 1/4000 d96a+flags 0x20']) assert.equal(sv[k], 1, `stock ${k} must be 1`);
  for (const k of ['M 1/4000 single', 'M 1/4000 silent fpn', 'P 1/4000']) assert.equal(sv[k], 0, `stock ${k} must be 0`);
  console.log('[PASS] stock decider 0x602b6200: silent / continue_mode 4 / d96a+0x20 -> 1; mechanical, silent+fpn -> 0');
  const pat = await matrix([EDITS], 'patched');
  const rows = [];
  CASES.forEach((c, i) => {
    const st = stock.open[i], op = pat.open[i], cl = pat.closed[i];
    const want = PROBE.has(c[0]) ? 1 : st.v;
    assert.equal(op.v, want, `${c[0]}: patched (gate open) d0 = ${op.v}, want ${want} (stock ${st.v})`);
    assert.equal(cl.v, st.v, `${c[0]}: patched (gate closed) d0 = ${cl.v}, stock ${st.v}`);
    for (const k of ['d2', 'd3', 'a2', 'a3', 'sp']) {
      assert.equal(op.regs[k], st.regs[k], `${c[0]}: ${k} hook ${op.regs[k]} != stock ${st.regs[k]}`);
      assert.equal(cl.regs[k], st.regs[k], `${c[0]}: ${k} gate-closed ${cl.regs[k]} != stock ${st.regs[k]}`);
    }
    for (const r of [st, op, cl]) assert.equal(parseInt(r.regs.a0, 16), S, `${c[0]}: a0 at resume != 0x6223d2dc`);
    rows.push(`${c[0]}=${st.v}/${op.v}`);
  });
  console.log(`[PASS] rs decider matrix (stock/patched): ${rows.join(', ')}`);
  console.log('[PASS] gate closed (boot window): every case stock; d2/d3/a2/a3/sp equal stock, a0 = 0x6223d2dc in all runs');
  console.log('rs probe verify PASS (emulator-only)');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}
