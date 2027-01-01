#!/usr/bin/env node
/**
 * om-emu verifier for the Diorama movie-mode hook of feature_movie_rate (port/docs/movie_artcrash.md). emulator-only.
 *
 * Defect: pm 106 (ART slots 11/12, Diorama I/II) makes the stock recorder pick movie kind 3 (time-lapse: every captured
 * frame is output `repeat` times). feature_movie_rate lifts the 2 fps capture limit but not the repeat, so at 30p the slots
 * output 30 x 2 = 60 frames/s. Check, with the real stock functions (0x60314c10 kind, 0x60327271 repeat, 0x60316716 reader B)
 * and the shipped starter LOOKS.BIN: for all 16 slots, 4K and FHD 30p, reader B fps x repeat <= movie fps (30).
 * Also: pm 106 without an active look (no LOOKS.BIN) and gate closed = identical to stock; d3/a3/a2 survive the hook;
 * the hook site is a 5 B jmp to a gate in the Sec 1/2 tail (never Sec 7).
 * Sound (port/docs/v0.5.1_diorama_sound.md): a stock rule forces sid 102 to 0 in these slots, which muted the clip. With an active look
 * the user's own choice decides: 1/0/2 -> kind 1/2/1 and the recorder's Wav.mute_flg (0x603147f9 -> 0xa2734e68+560) 0/1/0;
 * without a look the kind stays 3 (muted) for every choice.
 * E140_EDITS=<edits.json[,..]> uses given recipes (e.g. port/releases/v0.5.0-rc8/edits.json) instead of building.
 */
import { omEmu } from './om_emu.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-diorama-'));
const tp = (n) => path.join(TMP, n);
const CARD = omEmu('emu/bin/card.mjs');
const hex = (n) => `0x${n.toString(16)}`;
const SITE = 0x60314c39, READY_HI = 0xa272e471;
const SID = [8, 8, 9, 10, 10, 11, 12, 12, 13, 13, 13, 14, 14, 15, 15, 16], PM = [100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 106, 106, 111, 112, 113];
// pm per slot: only the Diorama slots (11, 12) matter for the kind, the others use the real picture-mode numbers of reader B's table
PM.splice(0, PM.length, 100, 100, 101, 102, 102, 103, 104, 104, 105, 105, 105, 106, 106, 107, 107, 108);
const REG = { d1: 0x11111111, d2: 0x22222222, d3: 0x33333333, a2: 0x44444444, a3: 0x55555555 };

function buildDev() {
  const out = tp('dev.json');
  const r = spawnSync('python3', ['-c', `
import sys, json
sys.path.insert(0, 'port/scripts')
import build_em10iv as b
cfg = b.load_cfg(); _, _, bk = b.check_stock_and_decode(cfg)
spec, _, _ = b.build_dev_modules(cfg, bk[0x100]['dec'], b.TARGETS['caduceus_both_full_ux'] + ['feature_movie_rate', 'feature_movie_still_fx'], version='0.5', film_entry='both')
json.dump(spec, open(${JSON.stringify(out)}, 'w'))
`], { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
  if (r.status !== 0) throw new Error(`build failed:\n${r.stdout}\n${r.stderr}`);
  return out;
}
const EDITS = (process.env.E140_EDITS || buildDev()).split(',');

function mkCard(withLooks) {
  const c = tp(withLooks ? 'looks.card' : 'none.card');
  assert.equal(spawnSync('node', [CARD, 'new', c, '--model', 'E140', '--force'], { cwd: ROOT }).status, 0);
  if (withLooks) {
    const lf = tp('LOOKS.BIN');
    const g = spawnSync('python3', ['port/scripts/make_starter_looks.py', '--out', lf], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(g.status, 0, g.stderr);
    assert.equal(spawnSync('node', [CARD, 'put', c, lf, 'EM10MOD/LOOKS.BIN'], { cwd: ROOT }).status, 0);
  }
  return c;
}
const withLooks = mkCard(true), noLooks = mkCard(false);

// one recorder probe: kind (0x60314c10), repeat (0x60327271), reader B fps for pm / size at 30p
async function probe(label, patch, card, { closed = false, navSlots = true } = {}) {
  const s = await openSession({ model: 'E140', patch, card, say: () => {} });
  const res = [];
  try {
    const call = (o) => { const r = s.input({ type: 'debug', op: 'call', restore: true, ...o }); assert.equal(r.debug?.ok, true, JSON.stringify(r.debug)); return r.debug; };
    for (const t of ['wait:800', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']) assert.equal(s.step(t).ok, true);
    const saved = s.step(`read:${hex(READY_HI)}:1`).hex;
    let row = -1;
    for (let slot = 0; slot < 16; slot++) {
      while (row < slot) { for (const t of ['ok', 'down', 'ok']) assert.equal(s.step(t).ok, true); row++; }
      assert.equal(s.step('setting:111').setting.value, SID[slot]);
      const pm = PM[slot];
      for (const size of [8, 6]) {
        const cfg = Buffer.alloc(16); cfg[0] = size; cfg[1] = 30; cfg[2] = pm; cfg[5] = 30; cfg.writeUInt16LE(100, 8);
        const M = [['0xa2734e52', cfg.toString('hex')], ['0xa2734ea2', '0000']];
        if (closed) M.push([hex(READY_HI), (parseInt(saved, 16) & 0xfe).toString(16).padStart(2, '0')]);
        const st = Buffer.alloc(64); st.writeUInt16LE(30, 2); st[5] = pm; st[7] = size; st[8] = 30;
        const B = call({ fn: 0x60316716, frame: [0xe0, 72], scratch: 0x400, regs: { ...REG, a0: 'scratch' }, mem: [['scratch', st.toString('hex')], ...(closed ? [M[2]] : [])], read: [['scratch+12', 2]] });
        const K = call({ fn: 0x60314c10, frame: [0xa0, 16], regs: { ...REG, d0: pm }, mem: M, read: [['0xa2730f5c', 1]] });
        const kindHex = K.reads[0].hex;
        const R = call({ fn: 0x60327271, frame: [0xf0, 44], scratch: 0x100, regs: { ...REG, d0: 1, a0: 'scratch' }, mem: [...M, ['0xa2730f5c', kindHex], ['scratch', '00'.repeat(16)]], read: [['scratch', 8]] });
        const rb = Buffer.from(R.reads[0].hex, 'hex');
        const fps = Buffer.from(B.reads[0].hex, 'hex').readUInt16LE(0);
        const regs = ['d3', 'a2', 'a3'].map((k) => K.regs[k] >>> 0);
        res.push({ slot, pm, size, fps, kind: parseInt(kindHex, 16), mode: rb.readUInt32LE(0), rep: rb[4], regs, d0: K.regs.d0 >>> 0 });
      }
    }
    assert.equal(s.step(`read:${hex(READY_HI)}:1`).hex, saved, 'READY not restored');
    s.close();
  } catch (e) { try { s.close(); } catch {} throw e; }
  console.log(`  ${label}: slots 11/12 ->`, res.filter((r) => r.pm === 106).map((r) => `${r.size === 8 ? '4K' : 'FHD'} fps=${r.fps} kind=${r.kind} rep=${r.rep} out/s=${r.fps * r.rep}`).join('; '));
  return res;
}

// ---- 1. bytes ------------------------------------------------------------------------------------------------
const spec = { edits: EDITS.flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')).edits) };
// v0.5.2: gates may also sit in the Section 1 extension, but only when this recipe raises the Section 1 end (0x600457ac).
const SEC1_END = spec.edits.some((e) => Number(e.addr) === 0x600457ac) ? 0x60211000 : 0x60210800;
const secOf = (a) => (a >= 0x60210078 && a < SEC1_END ? 1 : a >= 0x6055b690 && a < 0x6055b800 ? 2 : a >= 0x61378c68 && a < 0x61379000 ? 7 : 0);
const hook = spec.edits.find((x) => Number(x.addr) === SITE);
if (!hook) { console.log('[FAIL-EXPECTED-ON-RC8] no edit at 0x60314c39 (no Diorama movie hook in this recipe)'); }
else {
  assert.equal(hook.expect, '16aa6ac906'); assert.equal(hook.new.length, 10, '5 B jmp'); assert.equal(hook.new.slice(0, 2), 'dc');
  const tgt = (SITE + Buffer.from(hook.new, 'hex').readInt32LE(1)) >>> 0;
  assert.ok([1, 2].includes(secOf(tgt)), `0x60314c39 jumps to ${hex(tgt)} (sec ${secOf(tgt)}): gate must sit in the Sec 1/2 tail, never Sec 7`);
  const g = spec.edits.find((x) => Number(x.addr) === tgt);
  assert.ok(g && /section gate/.test(g.why), 'gate edit missing');
  assert.ok(g.new.startsWith('fe0271e472a201'), 'gate must test READY bit via btst 1,(0xa272e471)');
  console.log(`[PASS] hook bytes: 5 B jmp at 0x60314c39 -> gate ${hex(tgt)} (Sec ${secOf(tgt)})`);
}

// ---- 2. behaviour --------------------------------------------------------------------------------------------
const stockNo = await probe('stock, no looks', [], noLooks);
const mineLook = await probe('patched, starter looks', EDITS, withLooks);
const mineNone = await probe('patched, no LOOKS.BIN', EDITS, noLooks);
const mineClosed = await probe('patched, looks, gate closed', EDITS, withLooks, { closed: true });
const stockClosed = await probe('stock, looks card, gate closed', [], withLooks, { closed: true });

let fails = [];
for (const r of mineLook) if (r.fps * r.rep > 30) fails.push(`slot ${r.slot} pm ${r.pm} ${r.size === 8 ? '4K' : 'FHD'}: reader B fps ${r.fps} x repeat ${r.rep} = ${r.fps * r.rep} > 30`);
const cmp = (a, b, what) => a.forEach((r, i) => assert.deepEqual(r, b[i], `${what}: slot ${r.slot} size ${r.size} differs`));
cmp(mineNone, stockNo, 'pm 106 / all pm without a look must equal stock');
cmp(mineClosed, stockClosed, 'gate closed must equal stock');
// stock pm 106 without a look really is kind 3 / repeat 2 (the reference the hook must keep)
for (const r of stockNo.filter((x) => x.pm === 106)) assert.deepEqual([r.kind, r.rep], [3, 2], 'stock reference');
for (const r of mineLook) assert.deepEqual(r.regs, [REG.d3, REG.a2, REG.a3].map((v) => v >>> 0), `slot ${r.slot}: d3/a2/a3 changed`);
for (const r of mineLook.filter((x) => x.pm !== 106)) assert.equal(r.kind, stockNo.find((s) => s.slot === r.slot && s.size === r.size).kind, `slot ${r.slot}: kind of other pm changed`);
console.log('[PASS] pm 106 without look, all pm without look and gate closed equal stock; d3/a2/a3 preserved; other pm kinds unchanged');
if (fails.length) { console.log('[FAIL] frame rate x repeat exceeds the movie rate:\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('[PASS] 16 slots x {4K, FHD} 30p: reader B fps x repeat <= 30');

// ---- 3. sound: user choice -> kind -> Wav.mute_flg in the Diorama slots ---------------------------------------------------
async function sound(card) {
  const s = await openSession({ model: 'E140', patch: EDITS, card, say: () => {} });
  const out = [];
  try {
    const call = (o) => { const r = s.input({ type: 'debug', op: 'call', restore: true, ...o }); assert.equal(r.debug?.ok, true, JSON.stringify(r.debug)); return r.debug; };
    const steps = (l) => { for (const t of l) assert.equal(s.step(t).ok, true, t); };
    steps(['wait:800', 'menu', 'ok', 'down', 'ok', 'down', 'down', 'down', 'down', 'down', 'down', 'ok']);
    for (let slot = 0; slot <= 12; slot++) {
      steps(['ok', 'down', 'ok']);
      if (PM[slot] !== 106) continue;
      assert.equal(s.step('setting:111').setting.value, SID[slot]);
      assert.equal(s.step('setting:102').setting.value, 0, 'stock rule: sid 102 = 0 while Diorama is selected');
      const cfg = Buffer.alloc(16); cfg[0] = 8; cfg[1] = 30; cfg[2] = 106; cfg[5] = 30; cfg.writeUInt16LE(100, 8);
      const M = [['0xa2734e52', cfg.toString('hex')], ['0xa2734ea2', '0000']];
      for (const user of [1, 0, 2]) {
        call({ fn: 0x602dae94, frame: [0, 4], restore: false, regs: { ...REG, d0: 102, d1: user, a0: 0 } });
        const K = call({ fn: 0x60314c10, frame: [0xa0, 16], regs: { ...REG, d0: 106 }, mem: M, read: [['0xa2730f5c', 1]] });
        assert.deepEqual(['d3', 'a2', 'a3'].map((k) => K.regs[k] >>> 0), [REG.d3, REG.a2, REG.a3].map((v) => v >>> 0), 'd3/a2/a3 changed');
        const W = call({ fn: 0x603147f9, frame: [0xa0, 56], regs: REG, mem: [...M, ['0xa2730f5c', K.reads[0].hex]], read: [[hex(0xa2734e68 + 560), 2]] });
        out.push([slot, user, parseInt(K.reads[0].hex, 16), Buffer.from(W.reads[0].hex, 'hex').readUInt16LE(0)].join('/'));
        assert.equal(s.step('setting:102').setting.value, 0, 'sid 102 itself is not changed');
      }
      call({ fn: 0x602dae94, frame: [0, 4], restore: false, regs: { ...REG, d0: 102, d1: 1, a0: 0 } });
    }
    s.close();
  } catch (e) { try { s.close(); } catch {} throw e; }
  return out;
}
assert.deepEqual(await sound(withLooks), [11, 12].flatMap((n) => [`${n}/1/1/0`, `${n}/0/2/1`, `${n}/2/1/0`]), 'look active: slot/user/kind/mute');
assert.deepEqual(await sound(noLooks), [11, 12].flatMap((n) => [1, 0, 2].map((u) => `${n}/${u}/3/1`)), 'no look: slot/user/kind/mute = stock Diorama');
console.log('[PASS] slots 11/12 with a look: Movie Sound on/off/2 -> kind 1/2/1, Wav.mute_flg 0/1/0; without a look kind 3, muted (stock)');
console.log('verify_movie_diorama_emu: PASS (emulator-only)');
