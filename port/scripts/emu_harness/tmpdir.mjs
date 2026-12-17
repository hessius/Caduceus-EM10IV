// Per-run temp directory shared by the regression script and its child verify scripts.
// The top-level process creates it and exports E140_TMPDIR; children inherit it and
// never delete it. The creator removes it on exit code 0 only (kept on failure for debugging).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let dir = process.env.E140_TMPDIR;
if (!dir || !fs.existsSync(dir)) {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e140-run-'));
  process.env.E140_TMPDIR = dir;
  process.on('exit', (code) => {
    if (code === 0) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
    } else {
      process.stderr.write(`[tmpdir] kept ${dir} (exit ${code})\n`);
    }
  });
}

export const TMPDIR = dir;
/** Path of a named temp file/dir inside this run's private directory. */
export function tp(name) {
  return path.join(dir, name);
}
