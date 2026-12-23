#!/usr/bin/env node
/**
 * om-emu verifier for feature_video_rot (#125, build flag --video-rot). All results emulator-only.
 *
 * om-emu records no movie and does not run the orientation module (its statics stay 0 after boot), so every
 * check drives the real code with debug calls, after a full boot of the patched image. "Stock" = the same
 * site with the section gate closed (COPIED bit 8 cleared): the gate then runs the relocated stock bytes, which
 * section_gate.py proved re-assemble to the site's stock bytes.
 *
 *  S  REC_START: dispatcher 0x603e0eec entered at the hook site 0x603e0f40 with a0 = the real table entry (id 2),
 *     through the stock REC_START case 0x603e0f5b, stop after its handler call at 0x603e0f6e; real
 *     getter 0x6006d167 and its real table 0x61b21834 (states 1..4 -> EXIF 1/6/3/8) plus forced unknown codes,
 *     mute on/off, old latch 0/6. Latch == 3/6/8 else 0 (mute -> 0); neighbours untouched; a fake callee records
 *     d0..a3 + sp at its entry: equal to the stock path; registers at the resume equal too.
 *  F  REC_FREE: same with entry id 4 (case 0x603e0f87, replayed by rd_free) -> 0x603e0f9a: latch 0 afterwards,
 *     d0 (return) and registers kept.
 *  D  every jump-table entry but REC_FREE (F covers it): gate open reaches the same case with the same registers as stock.
 *  M  tkhd: the real serialiser 0x61308ab6 (through the site 0x61308ad0 -> gate -> rot_mat), 3840x2160 and
 *     1920x1080, latch 0/1/3/6/8/2/7/0x86/0xff, over a fresh and a stale rotated struct: output box == stock
 *     bytes except the 36 matrix bytes, matrix == expected (identity for anything but 3/6/8), struct changed
 *     only in the matrix words, d0/d2/d3/a2/a3/sp equal.
 *  Q  sequence: start(6) -> tkhd x2 (rotated) -> free -> tkhd (identity); start(level) -> identity.
 *  X  ffprobe/ffmpeg (if installed): the emulator's matrix bytes in a scratch MOV give rotation 0/-90/90/180 and
 *     the upright frame == PIL's EXIF transpose of the stored frame for the same code.
 *  W  write-probe: no write to the latch byte while booting the patched image, live view, menu, all mode-dial
 *     positions and a still shot (weak: the orientation module itself does not run in om-emu).
 * E140_EDITS: verify a given edits.json (default: build caduceus_art_ux_video_rot).
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(omEmu('emu/host/session.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-videorot-'));
const EDITS = process.env.E140_EDITS || path.join(TMP, 'rot.json');
const hex = (n) => `0x${(n >>> 0).toString(16)}`;

const DISP = 0x603e0eec;
const D_SITE = 0x603e0f40, JT = 0x60536088, JT_N = 32;          // AVM dispatch `mov (4,a0),a0; jmp (a0)`, jump table {id, case}
const S_ENT = JT + 2 * 8, S_RES = 0x603e0f6e, S_FN = 0x603e1160;   // id 2 = REC_START case 0x603e0f5b
const F_ENT = JT + 4 * 8, F_RES = 0x603e0f9a, F_FN = 0x603e12f1;   // id 4 = REC_FREE case 0x603e0f87
const SER = 0x61308ab6, M_SITE = 0x61308ad0;
const LATCH = 0x6203c8ba, MUTE = 0x6203c89c, STATE = 0x6203c8a0, TABLE = 0x61b21834;
const RAM0 = 0x6203c8b0, RAM_LEN = 0x10;        // latch neighbourhood checked byte for byte
const REC = 0x6122bf00;                          // fake-callee record (unused Sec 6 ext flash; RAM in om-emu; restored)
const COPIED_HI = 0xa272e475;
const ID = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];
const N = (v) => v >>> 0;
const expectMatrix = (code, w, h) => ({
  6: [0, 0x10000, 0, N(-0x10000), 0, 0, h, 0, 0x40000000],
  8: [0, N(-0x10000), 0, 0x10000, 0, 0, 0, w, 0x40000000],
  3: [N(-0x10000), 0, 0, 0, N(-0x10000), 0, w, h, 0x40000000],
}[code] || ID);

// ---- build + fake callee ---------------------------------------------------------------------------------------
const FAKE_SRC = `.am33_2
.text
.global _start
_start:
 mov d0,(${hex(REC)})
 mov d1,(${hex(REC + 4)})
 mov a0,(${hex(REC + 8)})
 mov a1,(${hex(REC + 12)})
 mov d2,(${hex(REC + 16)})
 mov d3,(${hex(REC + 20)})
 mov a2,(${hex(REC + 24)})
 mov a3,(${hex(REC + 28)})
 mov sp,a0
 mov a0,(${hex(REC + 32)})
 mov 0x4242,d0
 mov 0x5678,d1
 mov 0x9abc,a0
 mov 0xdef0,a1
 mov 0x77,d2
 mov 0x88,d3
 mov 0x99,a2
 mov 0xaa,a3
 ret [d2,d3,a2,a3],32
`;
const FAKE_PATH = path.join(TMP, 'fake.json');
{
  const py = `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
fake = {}
for at in (${S_FN}, ${F_FN}):
    blob, _ = b.assemble_asm(${JSON.stringify(FAKE_SRC)}, at, {}, audit=False)
    fake[str(at)] = blob.hex()
json.dump(fake, open(${JSON.stringify(FAKE_PATH)}, 'w'))
if ${process.env.E140_EDITS ? 'False' : 'True'}:
    cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
    spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_art_ux_video_rot'], version='0.4', film_entry='art-mode')
    json.dump(spec, open(${JSON.stringify(EDITS)}, 'w'))
`;
  const r = spawnSync('python3', ['-c', py], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
}
const FAKE = JSON.parse(fs.readFileSync(FAKE_PATH, 'utf8'));
const spec = JSON.parse(fs.readFileSync(EDITS, 'utf8'));
const stub = spec.edits.find((e) => /feature_video_rot stubs/.test(e.why || ''));
assert.ok(stub, 'feature_video_rot stubs missing from the edits');
const gates = {};
for (const [site, exp] of [[D_SITE, 'f82004f0f4'], [M_SITE, 'fad090004304']]) {
  const e = spec.edits.find((x) => Number(x.addr) === site);
  assert.ok(e && e.expect === exp, `hook ${hex(site)} missing or not stock-expecting`);
  gates[site] = Number(/section gate (0x[0-9a-f]+)/.exec(e.why)?.[1]);
  assert.ok(spec.edits.find((x) => Number(x.addr) === gates[site])?.new.startsWith('fe0275e472a201'), `gate for ${hex(site)} missing`);
}
console.log(`[PASS] bytes: stubs ${stub.addr} (${stub.new.length / 2} B); gates ${Object.entries(gates).map(([s, g]) => `${hex(+s)}->${hex(g)}`).join(', ')}`);

// ---- session ---------------------------------------------------------------------------------------------------
const s = await openSession({ model: 'E140', patch: [EDITS], say: () => {} });
const fails = [];
const u32le = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(N(v)); return b.toString('hex'); };
const u16le = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff); return b.toString('hex'); };
const neighbours = (latch) => {
  const b = Buffer.from(Array.from({ length: RAM_LEN }, (_, i) => (i * 7 + 3) & 0xff));
  b[LATCH - RAM0] = latch; b[LATCH + 1 - RAM0] = 0x5a;
  return b;
};
try {
  assert.equal(s.step('wait:1500').ok, true);
  const copied = parseInt(s.step(`read:${hex(COPIED_HI)}:1`).hex, 16);
  const gateMem = (open) => (open ? [] : [[hex(COPIED_HI), (copied & 0xfe).toString(16).padStart(2, '0')]]);
  const call = (q) => {
    const r = s.input({ type: 'debug', op: 'call', restore: true, ...q });
    assert.equal(r.debug?.ok, true, r.debug?.error?.message || JSON.stringify(r.debug).slice(0, 400));
    return r.debug;
  };
  const recRegs = (h) => { const b = Buffer.from(h, 'hex'); return ['d0', 'd1', 'a0', 'a1', 'd2', 'd3', 'a2', 'a3', 'sp'].map((k, i) => [k, b.readUInt32LE(i * 4)]); };

  // S/F: one dispatch through a hook site; mem: neighbours, mute, state, table entry, fake callee, record
  const dispatch = ({ ent, res, fn, open, latch, mute = 0, state = 2, code = null, keepLatch = false }) => {
    const mem = [];
    if (!keepLatch) mem.push([hex(RAM0), neighbours(latch).toString('hex')]);
    mem.push([hex(MUTE), u32le(mute)], [hex(STATE), u32le(state)]);
    if (code !== null) mem.push([hex(TABLE + 2 * state), u16le(code)]);
    mem.push([hex(fn), FAKE[String(fn)]], [hex(REC), '00'.repeat(36)], ...gateMem(open));
    const d = call({
      fn: DISP, entry: D_SITE, stops: [res], scratch: 0x100,     // at the computed jump: a0 = the real table entry
      regs: { d0: (ent - JT) / 8, d1: 0x55aa, a0: ent, a1: JT, a2: 'scratch', a3: 'scratch+0x8', d2: (ent - JT) / 8, d3: 0x3333 },
      mem, read: [[hex(RAM0), RAM_LEN], [hex(REC), 36]],
    });
    assert.equal(d.end, 'stop', `dispatch entry ${hex(ent)}: did not stop at ${hex(res)} (${d.end})`);
    return { ram: Buffer.from(d.reads[0].hex, 'hex'), rec: recRegs(d.reads[1].hex), regs: d.regs };
  };
  const sameRegs = (a, b, keys) => keys.filter((k) => a[k] !== b[k]);

  // S
  let n = 0;
  const UNKNOWN = [0, 2, 4, 5, 7, 9, 0x103, 0x106, 0xff03, 0xffff];
  const cases = [];
  for (const st of [1, 2, 3, 4]) cases.push({ state: st, code: null, real: { 1: 1, 2: 6, 3: 3, 4: 8 }[st] });
  for (const c of [1, 3, 6, 8, ...UNKNOWN]) cases.push({ state: 2, code: c, real: c });
  for (const mute of [0, 1]) for (const cs of cases) for (const old of [0, 6]) {
    const q = { ent: S_ENT, res: S_RES, fn: S_FN, latch: old, mute, state: cs.state, code: cs.code };
    const a = dispatch({ ...q, open: false });
    const b = dispatch({ ...q, open: true });
    const want = mute === 1 ? 0 : [3, 6, 8].includes(cs.real) ? cs.real : 0;
    const wantRam = neighbours(old); wantRam[LATCH - RAM0] = want;
    const bad = [];
    if (!a.ram.equals(neighbours(old))) bad.push('stock path changed RAM');
    if (!b.ram.equals(wantRam)) bad.push(`latch ${b.ram[LATCH - RAM0]} != ${want} or neighbours touched`);
    if (JSON.stringify(a.rec) !== JSON.stringify(b.rec)) bad.push(`callee entry regs ${JSON.stringify(b.rec)} != stock ${JSON.stringify(a.rec)}`);
    const dr = sameRegs(a.regs, b.regs, ['d0', 'd1', 'd2', 'd3', 'a0', 'a1', 'a2', 'a3', 'sp']);
    if (dr.length) bad.push(`resume regs differ: ${dr}`);
    n++;
    if (bad.length) fails.push(`S mute=${mute} state=${cs.state} code=${cs.code ?? 'table'} old=${old}: ${bad.join('; ')}`);
  }
  console.log(`[${fails.length ? 'FAIL' : 'PASS'}] S REC_START: ${n} cases (real table states 1..4 = EXIF 1/6/3/8, unknown codes, mute, stale latch)`);

  // F
  const f0 = fails.length; n = 0;
  for (const old of [0, 1, 3, 6, 8, 0xff]) {
    const q = { ent: F_ENT, res: F_RES, fn: F_FN, latch: old };
    const a = dispatch({ ...q, open: false });
    const b = dispatch({ ...q, open: true });
    const wantRam = neighbours(old); wantRam[LATCH - RAM0] = 0;
    const bad = [];
    if (!b.ram.equals(wantRam)) bad.push(`latch ${b.ram[LATCH - RAM0]} != 0 or neighbours touched`);
    if (JSON.stringify(a.rec) !== JSON.stringify(b.rec)) bad.push('callee entry regs differ');
    const dr = sameRegs(a.regs, b.regs, ['d0', 'd1', 'd2', 'd3', 'a0', 'a1', 'a2', 'a3', 'sp']);
    if (dr.length) bad.push(`resume regs differ: ${dr}`);
    if (N(parseInt(b.regs.d0, 16)) !== 0x4242) bad.push(`d0 ${b.regs.d0} != callee's 0x4242`);
    n++;
    if (bad.length) fails.push(`F old=${old}: ${bad.join('; ')}`);
  }
  console.log(`[${fails.length > f0 ? 'FAIL' : 'PASS'}] F REC_FREE: ${n} cases (latch cleared, return value and registers kept)`);

  // D: every AVM jump-table entry (all 32, REC_START/REC_FREE included) reaches its case with the registers
  //    the stock jump leaves; for all but REC_START/REC_FREE the latch is untouched (rot_disp is on every command)
  const d0f = fails.length;
  const jt = Buffer.from(s.step(`read:${hex(JT)}:${JT_N * 8}`).hex, 'hex');
  const caseAddrs = [...new Set(Array.from({ length: JT_N }, (_, i) => jt.readUInt32LE(i * 8 + 4)))];
  for (let i = 0; i < JT_N; i++) {
    const ent = JT + i * 8, cs = jt.readUInt32LE(i * 8 + 4);
    if (cs === 0x603e0f87) continue;     // REC_FREE: replayed by rd_free, never reaches its case address; checked by F
    const run = (open) => {
      const d = call({
        fn: DISP, entry: D_SITE, stops: caseAddrs, scratch: 0x100,
        regs: { d0: jt.readUInt32LE(i * 8), d1: 0x55aa, a0: ent, a1: JT, a2: 'scratch', a3: 'scratch+0x8', d2: i, d3: 0x3333 },
        mem: [[hex(RAM0), neighbours(6).toString('hex')], ...gateMem(open)], read: [[hex(RAM0), RAM_LEN]],
      });
      return d;
    };
    const a = run(false), b = run(true);
    const bad = [];
    if (a.end !== 'stop' || b.end !== 'stop') bad.push(`end ${a.end}/${b.end}`);
    const pcA = N(Number(a.stop?.runtime)), pcB = N(Number(b.stop?.runtime));
    if (pcA !== cs || pcB !== cs) bad.push(`stop ${hex(pcB)} / stock ${hex(pcA)} != case ${hex(cs)}`);
    const dr = sameRegs(a.regs, b.regs, ['d0', 'd1', 'd2', 'd3', 'a0', 'a1', 'a2', 'a3', 'sp']);
    if (dr.length) bad.push(`regs differ: ${dr}`);
    const ramB = Buffer.from(b.reads[0].hex, 'hex');
    if (cs !== 0x603e0f5b && !ramB.equals(neighbours(6))) bad.push('latch/neighbours changed');
    if (bad.length) fails.push(`D entry ${i} (case ${hex(cs)}): ${bad.join('; ')}`);
  }
  console.log(`[${fails.length > d0f ? 'FAIL' : 'PASS'}] D dispatch: all ${JT_N} jump-table entries reach their case (${caseAddrs.length} distinct; REC_FREE is F) with the stock registers; latch untouched except REC_START`);

  // M: the real serialiser; THIS scratch+0 (0x400), DESC +0x400, OUT +0x800 (0x400), OUTLEN +0xc00
  const obj = (w, h, mat) => {
    const b = Buffer.from(Array.from({ length: 0x400 }, (_, i) => (i * 11 + 5) & 0xff));
    mat.forEach((v, i) => b.writeUInt32LE(N(v), 144 + 48 + 4 * i));
    b.writeUInt32LE(N(w), 144 + 84); b.writeUInt32LE(N(h), 144 + 88);
    return b;
  };
  const tkhd = ({ w, h, pre, latch, open, keepLatch = false }) => {
    const mem = [['scratch', obj(w, h, pre).toString('hex')],
      ['scratch+0x408', '=scratch+0x800'], ['scratch+0x40c', u32le(0x400)], ['scratch+0x414', u32le(0x40)], ...gateMem(open)];
    if (!keepLatch) mem.push([hex(LATCH), latch.toString(16).padStart(2, '0')]);
    const d = call({
      fn: SER, scratch: 0x1000, regs: { d0: 'scratch+0x400', a0: 'scratch', a1: 'scratch+0xc00' }, mem,
      read: [['scratch', 0x400], ['scratch+0x400', 0x20], ['scratch+0x800', 0x100], ['scratch+0xc00', 8], [hex(RAM0), RAM_LEN]],
    });
    assert.equal(d.end, 'return', `tkhd: ${d.end}`);
    const R = d.reads.map((x) => Buffer.from(x.hex, 'hex'));
    return { obj: R[0], desc: R[1], out: R[2], len: R[3], regs: d.regs };
  };
  const boxMatrix = (out) => Array.from({ length: 9 }, (_, i) => out.readUInt32BE(0x40 + 48 + 4 * i));
  const m0 = fails.length; n = 0;
  const seen = {};
  const SIZES = [[3840 << 16, 2160 << 16], [1920 << 16, 1080 << 16]];
  for (const [w, h] of SIZES) {
    const stale = expectMatrix(6, 1 << 16, 1 << 16);
    const stock = tkhd({ w, h, pre: ID, latch: 0, open: false });
    if (stock.out.readUInt32BE(0x40 + 84) !== N(w) || stock.out.readUInt32BE(0x40 + 88) !== N(h)) fails.push(`M: W/H not at box+84/+88 (${stock.out.slice(0x40 + 84, 0x40 + 92).toString('hex')})`);
    if (JSON.stringify(boxMatrix(stock.out)) !== JSON.stringify(ID)) fails.push('M: stock matrix != identity');
    for (const latch of [0, 1, 3, 6, 8, 2, 7, 0x86, 0xff]) for (const pre of [ID, stale]) {
      const r = tkhd({ w, h, pre, latch, open: true });
      const want = expectMatrix(latch, w, h);
      const wantOut = Buffer.from(stock.out);
      want.forEach((v, i) => wantOut.writeUInt32BE(N(v), 0x40 + 48 + 4 * i));
      const wantObj = obj(w, h, want);
      const bad = [];
      if (JSON.stringify(boxMatrix(r.out)) !== JSON.stringify(want.map(N))) bad.push(`matrix ${boxMatrix(r.out).map(hex)}`);
      if (!r.out.equals(wantOut)) bad.push('box bytes outside the matrix differ from stock');
      if (!r.obj.equals(wantObj)) bad.push('struct changed outside the matrix words');
      if (!r.desc.equals(stock.desc) || !r.len.equals(stock.len)) bad.push('descriptor/length differ');
      const dr = sameRegs(stock.regs, r.regs, ['d0', 'd2', 'd3', 'a2', 'a3', 'sp']);
      if (dr.length) bad.push(`regs differ: ${dr}`);
      if (![3, 6, 8].includes(latch) && !r.out.equals(stock.out)) bad.push('identity output != stock bytes');
      n++;
      if (bad.length) fails.push(`M ${w >>> 16}x${h >>> 16} latch=${latch} stale=${pre === stale}: ${bad.join('; ')}`);
      if (w === SIZES[0][0] && pre === ID && [1, 3, 6, 8].includes(latch)) seen[latch] = r.out.slice(0x40 + 48, 0x40 + 84).toString('hex');
    }
  }
  console.log(`[${fails.length > m0 ? 'FAIL' : 'PASS'}] M tkhd: ${n} cases (real serialiser; only the 36 matrix bytes differ from stock)`);

  // Q: sequence with the latch kept in RAM between calls
  const q0 = fails.length;
  const [w, h] = SIZES[0];
  s.step(`write:${hex(LATCH)}=00`);
  dispatch({ ent: S_ENT, res: S_RES, fn: S_FN, open: true, state: 2, keepLatch: true });       // real table: state 2 = EXIF 6
  const l1 = Buffer.from(s.step(`read:${hex(LATCH)}:1`).hex, 'hex')[0];
  const t1 = tkhd({ w, h, pre: ID, open: true, keepLatch: true });
  const t2 = tkhd({ w, h, pre: expectMatrix(6, w, h), open: true, keepLatch: true });
  dispatch({ ent: F_ENT, res: F_RES, fn: F_FN, open: true, keepLatch: true });
  const l2 = Buffer.from(s.step(`read:${hex(LATCH)}:1`).hex, 'hex')[0];
  const t3 = tkhd({ w, h, pre: expectMatrix(6, w, h), open: true, keepLatch: true });
  dispatch({ ent: S_ENT, res: S_RES, fn: S_FN, open: true, state: 1, keepLatch: true });       // level
  const t4 = tkhd({ w, h, pre: expectMatrix(6, w, h), open: true, keepLatch: true });
  s.step(`write:${hex(LATCH)}=00`);
  const M6 = JSON.stringify(expectMatrix(6, w, h).map(N)), MID = JSON.stringify(ID);
  if (l1 !== 6 || JSON.stringify(boxMatrix(t1.out)) !== M6 || JSON.stringify(boxMatrix(t2.out)) !== M6) fails.push(`Q start(6): latch ${l1}, matrices ${boxMatrix(t1.out).map(hex)} / ${boxMatrix(t2.out).map(hex)}`);
  if (l2 !== 0 || JSON.stringify(boxMatrix(t3.out)) !== MID) fails.push(`Q after free: latch ${l2}, matrix ${boxMatrix(t3.out).map(hex)}`);
  if (JSON.stringify(boxMatrix(t4.out)) !== MID) fails.push('Q re-latch level: not identity');
  console.log(`[${fails.length > q0 ? 'FAIL' : 'PASS'}] Q sequence: start(6) -> 2x rotated tkhd -> free -> identity; start(level) -> identity`);

  // W: write-probe of the latch over a fresh boot of the patched image + LV/menu/dial/shot
  const w0 = fails.length;
  for (const t of [`trace:mem:${hex(LATCH)}:2:w`, 'restart', 'wait:3000', 'menu', 'wait:800', 'menu', 'wait:800',
    ...Array.from({ length: 9 }, (_, i) => [`switch:mode_dial=${i}`, 'wait:600']).flat(), 's1', 's2', 'wait:1500']) {
    const r = s.step(t);
    assert.ok(r.ok, `${t}: ${JSON.stringify(r).slice(0, 300)}`);
    if (r.hit_counts && Object.keys(r.hit_counts).length) fails.push(`W ${t}: latch written ${JSON.stringify(r.hit_counts)}`);
  }
  s.step('trace:off');
  console.log(`[${fails.length > w0 ? 'FAIL' : 'PASS'}] W write-probe: no write to ${hex(LATCH)} over boot, LV, menu, mode dial 0..8, a still (orientation module not run by om-emu)`);

  const sum = s.close();
  assert.equal(sum.ok, true, `session errors ${JSON.stringify(sum.errors)}`);

  // X: ffprobe / ffmpeg direction check on a scratch clip
  const x = spawnSync('python3', [path.join(ROOT, 'port/scripts/emu_harness/video_rot_ffcheck.py'), JSON.stringify(seen), TMP], { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
  if (x.status === 3) console.log(`[SKIP] X ffprobe/ffmpeg: ${x.stdout.trim()}`);
  else if (x.status !== 0) fails.push(`X: ${x.stdout}${x.stderr}`);
  else console.log(`[PASS] X ${x.stdout.trim()}`);
} catch (e) {
  try { s.close(); } catch {}
  fs.rmSync(TMP, { recursive: true, force: true });
  throw e;
}
fs.rmSync(TMP, { recursive: true, force: true });
if (fails.length) {
  for (const f of fails.slice(0, 20)) console.log(`  ${f}`);
  console.log(`Video rotation verify FAIL (${fails.length})`);
  process.exit(1);
}
console.log('Video rotation verify PASS (emulator-only)');
