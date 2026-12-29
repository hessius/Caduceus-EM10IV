#!/usr/bin/env node
/**
 * Programmatic wrapper around `refs/om-emu/emu/bin/session.mjs --model E140`.
 * Parses NDJSON step lines and returns `{ ok, steps, summary, cardGetData, stdout, stderr }`.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { omEmu } from './om_emu.mjs';

export const ROOT = path.resolve(new URL('../../..', import.meta.url).pathname);
const SESSION_MJS = omEmu('emu/bin/session.mjs');

export function runEmu({
  patches = [],
  card = null,
  cardPut = [],
  cardGet = [],
  outDir = null,
  device = 'tft',
  a15 = 'auto',
  tokens = [],
  timeoutMs = 120000,
} = {}) {
  const args = [SESSION_MJS, '--model', 'E140'];
  for (const p of patches) args.push('--patch', String(p));
  if (card) args.push('--card', String(card));
  for (const [dosPath, localPath] of cardPut) args.push('--card-put', `${dosPath}=${localPath}`);
  for (const [dosPath, localPath] of cardGet) args.push('--card-get', `${dosPath}=${localPath}`);
  if (device) args.push('--device', device);
  if (a15) args.push('--a15', a15);
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    args.push('--out', outDir);
  }
  args.push(...tokens);

  const res = spawnSync(process.execPath, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
  });

  const steps = [];
  let summary = null;
  const nonJson = [];
  for (const line of (res.stdout || '').split('\n')) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('{')) {
      try {
        const obj = JSON.parse(t);
        if (obj.summary) summary = obj;
        else steps.push(obj);
        continue;
      } catch {
        // fall through
      }
    }
    nonJson.push(line);
  }

  return {
    code: res.status,
    ok: res.status === 0 && Boolean(summary?.ok),
    steps,
    summary,
    nonJson,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}
