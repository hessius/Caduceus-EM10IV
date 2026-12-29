/**
 * Draw one OSD icon through the global icon hook (0x60d05896) and return its pixels, for the look tile tests.
 * Look tiles are filled rectangles sent to the canvas' device function (table +92). The call runs on a scratch canvas whose
 * fill function is a small recorder, and the recorded rectangles are painted here. Stock icons stop at the stock bitmap
 * drawing (0x60d05939) and come back with their header only.
 */
import assert from 'node:assert/strict';

const ICON_DRAW = 0x60d05896, INNER_BLIT = 0x60d05939, ICON_TBL_PTR = 0x61fc0e58;
// mov (700,a0),a1; store d0 d1 (4,sp) (8,sp) (12,sp); add 20,a1; mov a1,(700,a0); rets
const RECORDER = 'fa24bc02f81100f815045804f811085808f8110c580cf811102114fa34bc02f0fc';
const CANVAS = 0, DEVICE = 0x300, CODE = 0x400, LOG = 0x500, LOG_LEN = 200 * 20;
const at = (off) => `scratch+0x${off.toString(16)}`;
const i16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeInt16LE(x, i * 2)); return b.toString('hex'); };

/** -> { fmt, w, h } for a stock icon, { fmt: 'tile', w, h, rects, rows } for a look tile (rows[y][x] = palette index). */
export function drawIcon(s, rid, { x = 10, y = 0, cw = 64, ch = 60, origin = [0, 0], clip = [0, 0, 999, 999] } = {}) {
  const u32 = (a) => Buffer.from(s.input({ type: 'debug', op: 'read', addr: a >>> 0, size: 4 }).debug.hex, 'hex').readUInt32LE(0);
  const entry = u32(ICON_TBL_PTR) + rid * 4;
  const r = s.input({
    type: 'debug', op: 'call', fn: ICON_DRAW, frame: [0xf0, 40], stops: [INNER_BLIT], limit: 400000, scratch: LOG + LOG_LEN,
    regs: { d0: x, d1: y, a0: at(CANVAS), a1: entry }, stack: [cw, ch, rid],
    mem: [[at(CANVAS + 12), i16(...origin)], [at(CANVAS + 24), i16(...clip)], [at(CANVAS + 72), `=${at(DEVICE)}`],
      [at(CANVAS + 700), `=${at(LOG)}`], [at(DEVICE + 92), `=${at(CODE)}`], [at(CODE), RECORDER]],
    read: [[at(CANVAS + 700), 4], [at(LOG), LOG_LEN]],
  });
  const d = r.debug;
  assert.ok(d?.end === 'stop' || d?.end === 'return', `icon 0x${rid.toString(16)}: ${JSON.stringify(d?.error ?? r).slice(0, 400)}`);
  const ic = u32(entry), hw = u32(ic), w = hw >>> 16, h = u32(ic + 4) & 0xffff;
  if (d.end === 'stop') return { fmt: hw & 0xffff, w, h };
  const n = (Buffer.from(d.reads[0].hex, 'hex').readUInt32LE(0) - parseInt(d.reads[1].addr, 16)) / 20;
  assert.ok(n > 0 && n <= LOG_LEN / 20, `icon 0x${rid.toString(16)}: ${n} rectangles`);
  const b = Buffer.from(d.reads[1].hex, 'hex');
  const rows = Array.from({ length: h }, () => new Array(w).fill(0));
  for (let i = 0; i < n; i++) {
    const [rx, ry, rw, rh, c] = [0, 4, 8, 12, 16].map((o) => b.readInt32LE(i * 20 + o));
    assert.ok(rw > 0 && rh > 0, `icon 0x${rid.toString(16)}: empty rectangle`);
    for (let j = 0; j < rh; j++) for (let k = 0; k < rw; k++) {
      const px = rx + k - x + origin[0], py = ry + j - y + origin[1];
      assert.ok(px >= 0 && px < w && py >= 0 && py < h, `icon 0x${rid.toString(16)}: (${px},${py}) outside the tile`);
      rows[py][px] = c;
    }
  }
  return { fmt: 'tile', w, h, rects: n, rows };
}
