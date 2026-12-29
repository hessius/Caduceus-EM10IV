#!/usr/bin/env node
/**
 * Phase 2 Mac tool: trace_diff — compares a camera EM10MOD/TRACE.TXT against om-emu
 * (or compares two TRACE.TXT files directly) and reports the first difference.
 *
 * Usage:
 *   node port/scripts/trace_diff.mjs <camera_TRACE.TXT> [options]
 *   node port/scripts/trace_diff.mjs --compare <traceA.txt> <traceB.txt>
 *
 * Options:
 *   --patch <edits.json>     Firmware patch edits.json to run in om-emu
 *   --dial <0..8>            Mode dial position in om-emu (e.g. 2 for mode menu, 8 for P)
 *   --set <sid>=<val>        Set a setting via SET:sid=val before replay (repeatable)
 *   --prop <key>:<idx>=<val> Set raw property via prop_setter before replay (repeatable, hex or dec)
 *   --keys <k1,k2,...>       Explicit om-emu key sequence instead of inferring from TRACE.TXT R entries
 *   --card <file>            Formatted SD card image for om-emu
 *   --looks <file>           LOOKS.BIN to place at EM10MOD\LOOKS.BIN on card
 *   --ignore-boot            Skip leading emu events before the first matching raw key event
 *   --dump-emu <file>        Write om-emu's recorded trace to a TRACE.TXT file
 *   --json                   Print machine-readable JSON result
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Verified E140 raw key code (low 16 bits of 0x0200kkkk / 0x0201kkkk) -> om-emu control id
export const RAW_KEY_TO_EMU = {
  0x0004: 'ok',
  0x0005: 'up',
  0x0006: 'down',
  0x0007: 'left',
  0x0008: 'right',
  0x0084: 'delete',
  0x0087: 'play',
  0x0089: 'menu',
  0x0100: 's1',
  0x0101: 's2',
  0x1205: 'info',
  0x1208: 'exp',
  0x1209: 'exp',
  0x120a: 'rec',
  0x1224: 'shortcut',
  0x2202: 'fw_2202',
};

export const CA_EVENT_NAMES = {
  0x01000002: 'EV_MENU_BACK',
  0x01000006: 'EV_REC_KEY',
  0x0100001a: 'EV_OK_ON',
  0x0100001b: 'EV_OK_OFF',
  0x0100001e: 'EV_MENU_ON',
  0x0100001f: 'EV_MENU_OFF',
  0x01000026: 'EV_DELETE_ON',
  0x01000027: 'EV_DELETE_OFF',
  0x0100002e: 'EV_AEL_KEY',
  0x01000032: 'EV_TELECON_KEY',
  0x01000048: 'EV_FN9_ON',
  0x01000049: 'EV_FN9_OFF',
  0x0100004c: 'EV_FN10_ON',
  0x0100004d: 'EV_FN10_OFF',
  0x0100006d: 'EV_ASSIGN_ON',
  0x0100006e: 'EV_ASSIGN_OFF',
  0x0100008a: 'EV_SCP_ON',
  0x0100008b: 'EV_SCP_OFF',
  0x04000026: 'EV_PANEL_OPENED',
  0x04000027: 'EV_PANEL_CLOSED',
};

const h8 = (v) => (v >>> 0).toString(16).padStart(8, '0');
const h4 = (v) => (v & 0xffff).toString(16).padStart(4, '0');

/** Parse an EM10MOD/TRACE.TXT file into structured header, info, and entries. */
export function parseTraceText(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);
  let header = null;
  let info = null;
  let hasEnd = false;
  const entries = [];
  for (const line of lines) {
    let m;
    if ((m = /^CADUCEUS TRACE RUN ([0-9a-f]{8}) BUILD (\S+) E140 1\.1$/i.exec(line))) {
      header = { run: parseInt(m[1], 16), build: m[2] };
      continue;
    }
    if ((m = /^INFO flush ([0-9a-f]{8}) raw ([0-9a-f]{8}) ca ([0-9a-f]{8}) raw_drop ([0-9a-f]{8}) ca_drop ([0-9a-f]{8})(?: tick ([0-9a-f]{8}))?$/i.exec(line))) {
      info = {
        flush: parseInt(m[1], 16),
        raw: parseInt(m[2], 16),
        ca: parseInt(m[3], 16),
        raw_drop: parseInt(m[4], 16),
        ca_drop: parseInt(m[5], 16),
        tick: m[6] ? parseInt(m[6], 16) : 1,   // us per unit of the time column (older files: 1 us, 30 bits, wrapping every 1073.7 s)
      };
      continue;
    }
    if (line === 'END') {
      hasEnd = true;
      break; // E140 fopen("wb") overwrites from offset 0 without truncating shorter runs; END marks logical EOF
    }
    if ((m = /^([RC]) ([0-9a-f]{8}) ([0-9a-f]{8}) ([0-9a-f]{8}) ([0-9a-f]{4}) ([0-9a-f]{4})$/i.exec(line))) {
      entries.push({
        idx: entries.length,
        kind: m[1],
        time_us: (parseInt(m[2], 16) >>> 0) * (info?.tick ?? 1),
        raw_ev: parseInt(m[3], 16) >>> 0,
        ca_ev: parseInt(m[4], 16) >>> 0,
        ca_before: parseInt(m[5], 16) & 0xffff,
        ca_after: parseInt(m[6], 16) & 0xffff,
      });
      continue;
    }
    throw new Error(`Unrecognized TRACE.TXT line: ${JSON.stringify(line)}`);
  }
  return { header, info, entries, hasEnd };
}

export function formatTraceEntry(e) {
  const keyCode = e.raw_ev & 0xffff;
  const keyName = e.raw_ev ? `${(e.raw_ev >>> 16) === 0x0201 ? 'up:' : 'dn:'}${RAW_KEY_TO_EMU[keyCode] || `0x${h4(keyCode)}`}` : '-';
  const caName = e.ca_ev ? (CA_EVENT_NAMES[e.ca_ev] || `0x${h8(e.ca_ev)}`) : '-';
  return `${e.kind} raw=0x${h8(e.raw_ev)}(${keyName}) ca=0x${h8(e.ca_ev)}(${caName}) state=0x${h4(e.ca_before)}->0x${h4(e.ca_after)}`;
}

export function formatTraceFile(entries, { run = 1, build = 'om-emu', flush = 1 } = {}) {
  const rawN = entries.filter((e) => e.kind === 'R').length;
  const caN = entries.filter((e) => e.kind === 'C').length;
  const out = [
    `CADUCEUS TRACE RUN ${h8(run)} BUILD ${build} E140 1.1`,
    `INFO flush ${h8(flush)} raw ${h8(rawN)} ca ${h8(caN)} raw_drop 00000000 ca_drop 00000000`,
  ];
  for (const e of entries) {
    out.push(`${e.kind} ${h8(e.time_us || 0)} ${h8(e.raw_ev)} ${h8(e.ca_ev)} ${h4(e.ca_before)} ${h4(e.ca_after)}`);
  }
  out.push('END');
  return out.join('\r\n') + '\r\n';
}

/**
 * Extract om-emu key sequence from R entries (press events 0x0200kkkk).
 * Unmapped raw key codes fall back to `fw_<hex4>`.
 */
export function keysFromTrace(entries) {
  const keys = [];
  for (const e of entries) {
    if (e.kind !== 'R') continue;
    if ((e.raw_ev >>> 16) !== 0x0200) continue;
    const code = e.raw_ev & 0xffff;
    keys.push(RAW_KEY_TO_EMU[code] || `fw_${h4(code)}`);
  }
  return keys;
}

/**
 * Record an independent debug trace in an open om-emu session over `tokens`.
 * Uses ONLY om-emu's debugger traces on stock addresses (0x602d70b0, 0x60cf1535, 0x60cf16f5,
 * and memory watch on CA state 0x61bfe2cc) — completely independent of feature_trace!
 */
export function recordEmuDebugTrace(s, tokens, { initialLastRaw = 0 } = {}) {
  const PC_RAW = '0x602d70b0';
  const PC_CA_IN = '0x60cf1535';
  const PC_CA_OUT = '0x60cf16f5';
  const CA_STATE_ADDR = 0x61bfe2cc;

  const initHex = s.step(`read:0x${CA_STATE_ADDR.toString(16)}:2`).hex;
  let caState = Buffer.from(initHex, 'hex').readUInt16LE(0);
  let lastRaw = initialLastRaw >>> 0;
  const stack = [];
  const entries = [];

  // Arm code trace + CA-state write probe together via session trace tokens
  // (emits pc and mem hits in exact execution order inside r.hits)
  const arm = (on) => {
    if (on) {
      const r1 = s.step(`trace:${PC_RAW},${PC_CA_IN},${PC_CA_OUT}`);
      if (!r1.ok) throw new Error(`arm code trace failed: ${r1.error}`);
      const r2 = s.step(`trace:mem:0x${CA_STATE_ADDR.toString(16)}:2:w`);
      if (!r2.ok) throw new Error(`arm CA state mem trace failed: ${r2.error}`);
    } else {
      s.step('trace:off');
    }
  };

  arm(true);
  try {
    for (const tok of tokens) {
      const r = s.step(tok);
      if (!r.ok) throw new Error(`om-emu step ${JSON.stringify(tok)} failed: ${r.error}`);
      // r.hits already preserves exact chronological execution order across pc and mem probes
      for (const h of r.hits || []) {
        if (h.kind === 'mem') {
          caState = parseInt(h.value, 16) & 0xffff;
          continue;
        }
        const pc = (h.regs?.pc || h.pc || '').toLowerCase();
        if (pc === PC_RAW) {
          // At 0x602d70b0, d0 holds the 32-bit raw key event (0x0200kkkk / 0x0201kkkk)
          const rawEv = parseInt(h.regs.d0, 16) >>> 0;
          lastRaw = rawEv;
          entries.push({
            idx: entries.length,
            kind: 'R',
            time_us: Math.floor((h.lab_ns ?? r.lab_ns ?? 0) / 1000) >>> 0,
            raw_ev: rawEv,
            ca_ev: 0,
            ca_before: caState,
            ca_after: caState,
          });
        } else if (pc === PC_CA_IN) {
          const caEv = parseInt(h.regs.d0, 16) >>> 0;
          stack.push({ raw_ev: lastRaw, ca_ev: caEv, ca_before: caState });
        } else if (pc === PC_CA_OUT) {
          const top = stack.pop();
          if (top) {
            entries.push({
              idx: entries.length,
              kind: 'C',
              time_us: Math.floor((h.lab_ns ?? r.lab_ns ?? 0) / 1000) >>> 0,
              raw_ev: top.raw_ev,
              ca_ev: top.ca_ev,
              ca_before: top.ca_before,
              ca_after: caState,
            });
          }
        }
      }
      // Refresh caState from RAM after every step as a safety check
      const curHex = s.step(`read:0x${CA_STATE_ADDR.toString(16)}:2`).hex;
      caState = Buffer.from(curHex, 'hex').readUInt16LE(0);
    }
  } finally {
    arm(false);
  }
  return entries;
}

/**
 * Compare two trace entry arrays on (kind, raw_ev, ca_ev, ca_before, ca_after).
 * Returns { match: true } or { match: false, index, a, b, reason }.
 */
export function compareTraces(a, b, { ignoreRawCorrelation = false } = {}) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const ea = a[i], eb = b[i];
    const diffs = [];
    if (ea.kind !== eb.kind) diffs.push(`kind ${ea.kind} != ${eb.kind}`);
    if ((ea.kind === 'R' || !ignoreRawCorrelation) && ea.raw_ev !== eb.raw_ev) {
      diffs.push(`raw_ev 0x${h8(ea.raw_ev)} != 0x${h8(eb.raw_ev)}`);
    }
    if (ea.ca_ev !== eb.ca_ev) diffs.push(`ca_ev 0x${h8(ea.ca_ev)} != 0x${h8(eb.ca_ev)}`);
    if (ea.ca_before !== eb.ca_before) diffs.push(`ca_before 0x${h4(ea.ca_before)} != 0x${h4(eb.ca_before)}`);
    if (ea.ca_after !== eb.ca_after) diffs.push(`ca_after 0x${h4(ea.ca_after)} != 0x${h4(eb.ca_after)}`);
    if (diffs.length) {
      return { match: false, index: i, a: ea, b: eb, reason: diffs.join(', ') };
    }
  }
  if (a.length !== b.length) {
    return {
      match: false,
      index: n,
      a: a[n] || null,
      b: b[n] || null,
      reason: `length mismatch (${a.length} vs ${b.length})`,
    };
  }
  return { match: true, count: n };
}

function parseIntAuto(s) {
  return s.startsWith('0x') || s.startsWith('0X') ? parseInt(s, 16) : parseInt(s, 10);
}

async function main() {
  const argv = process.argv.slice(2);
  if (!argv.length || argv.includes('-h') || argv.includes('--help')) {
    console.log(
      'Usage:\n' +
      '  node port/scripts/trace_diff.mjs <camera_TRACE.TXT> [--patch edits.json] [--dial N] [--set sid=val] [--prop key:idx=val] [--keys k1,k2] [--dump-emu out.txt] [--json]\n' +
      '  node port/scripts/trace_diff.mjs --compare <traceA.txt> <traceB.txt> [--json]'
    );
    process.exit(0);
  }

  let compareFiles = null;
  let cameraFile = null;
  const patches = [];
  let dial = null;
  const sets = [];
  const props = [];
  let explicitKeys = null;
  let card = null;
  let looks = null;
  let dumpEmu = null;
  let ignoreBoot = false;
  let asJson = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--compare') { compareFiles = [argv[++i], argv[++i]]; }
    else if (a === '--patch') patches.push(argv[++i]);
    else if (a === '--dial') dial = parseInt(argv[++i], 10);
    else if (a === '--set') sets.push(argv[++i]);
    else if (a === '--prop') props.push(argv[++i]);
    else if (a === '--keys') explicitKeys = argv[++i].split(',').filter(Boolean);
    else if (a === '--card') card = argv[++i];
    else if (a === '--looks') looks = argv[++i];
    else if (a === '--dump-emu') dumpEmu = argv[++i];
    else if (a === '--ignore-boot') ignoreBoot = true;
    else if (a === '--json') asJson = true;
    else if (!a.startsWith('-') && !cameraFile) cameraFile = a;
    else throw new Error(`Unknown argument: ${a}`);
  }

  if (compareFiles) {
    const ta = parseTraceText(fs.readFileSync(compareFiles[0], 'utf8'));
    const tb = parseTraceText(fs.readFileSync(compareFiles[1], 'utf8'));
    const cmp = compareTraces(ta.entries, tb.entries);
    if (asJson) console.log(JSON.stringify({ fileA: compareFiles[0], fileB: compareFiles[1], ...cmp }, null, 2));
    else if (cmp.match) console.log(`MATCH: ${cmp.count} trace entries identical (${compareFiles[0]} vs ${compareFiles[1]})`);
    else {
      console.log(`DIFF at entry #${cmp.index}: ${cmp.reason}`);
      console.log(`  A: ${cmp.a ? formatTraceEntry(cmp.a) : '<EOF>'}`);
      console.log(`  B: ${cmp.b ? formatTraceEntry(cmp.b) : '<EOF>'}`);
    }
    process.exit(cmp.match ? 0 : 1);
  }

  if (!cameraFile) throw new Error('Provide a TRACE.TXT path or --compare <A> <B>');
  const cam = parseTraceText(fs.readFileSync(cameraFile, 'utf8'));
  const keys = explicitKeys || keysFromTrace(cam.entries);
  if (!keys.length) throw new Error(`No key presses found in ${cameraFile} (pass --keys k1,k2,...)`);

  const { openSession } = await import(path.join(ROOT, 'port/scripts/emu_harness/e140_session.mjs'));
  const opts = { model: 'E140', say: () => {} };
  if (patches.length) opts.patch = patches;
  if (card) opts.card = card;
  if (looks) opts.cardPut = [`EM10MOD\\LOOKS.BIN=${looks}`];

  const s = await openSession(opts);
  let emuEntries;
  try {
    s.step('wait:1500');
    if (dial !== null) {
      const r = s.step(`switch:mode_dial=${dial}`);
      if (!r.ok) throw new Error(`mode_dial=${dial}: ${r.error}`);
      s.step('wait:600');
    }
    for (const kv of sets) {
      const r = s.step(`SET:${kv}`);
      if (!r.ok) throw new Error(`SET:${kv}: ${r.error}`);
      s.step('wait:200');
    }
    for (const p of props) {
      const m = /^([^:]+):([^=]+)=(.+)$/.exec(p);
      if (!m) throw new Error(`Bad --prop ${p} (want key:idx=val)`);
      s.input({
        type: 'debug', op: 'call', fn: 0x6005ea20, frame: [0xf0, 40],
        regs: { d0: parseIntAuto(m[1]), d1: parseIntAuto(m[2]), a0: 0, a1: parseIntAuto(m[3]) },
      });
      s.step('wait:200');
    }
    const tokens = [];
    for (const k of keys) tokens.push(k, 'wait:400');
    emuEntries = recordEmuDebugTrace(s, tokens);
  } finally {
    try { s.close(); } catch {}
  }

  if (dumpEmu) {
    fs.writeFileSync(dumpEmu, formatTraceFile(emuEntries));
  }

  let camList = cam.entries;
  let emuList = emuEntries;
  if (ignoreBoot) {
    const firstCamR = camList.findIndex((e) => e.kind === 'R');
    const firstEmuR = emuList.findIndex((e) => e.kind === 'R');
    if (firstCamR > 0) camList = camList.slice(firstCamR);
    if (firstEmuR > 0) emuList = emuList.slice(firstEmuR);
  }

  const cmp = compareTraces(camList, emuList);
  if (asJson) {
    console.log(JSON.stringify({ camera: cameraFile, keys, camCount: camList.length, emuCount: emuList.length, ...cmp }, null, 2));
  } else if (cmp.match) {
    console.log(`MATCH: ${cmp.count} entries identical between ${cameraFile} and om-emu (keys: ${keys.join(', ')})`);
  } else {
    console.log(`FIRST DIFFERENCE at entry #${cmp.index}: ${cmp.reason}`);
    console.log(`  camera: ${cmp.a ? formatTraceEntry(cmp.a) : '<EOF>'}`);
    console.log(`  om-emu: ${cmp.b ? formatTraceEntry(cmp.b) : '<EOF>'}`);
    if (cmp.index > 0) {
      console.log('  context (previous entry):');
      console.log(`    camera[#${cmp.index - 1}]: ${formatTraceEntry(camList[cmp.index - 1])}`);
      console.log(`    om-emu[#${cmp.index - 1}]: ${formatTraceEntry(emuList[cmp.index - 1])}`);
    }
  }
  process.exit(cmp.match ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`trace_diff error: ${err.message}`);
    process.exit(2);
  });
}
