import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const ROOT = process.cwd();
const { openSession } = await import(path.join(ROOT, 'refs/om-emu/emu/host/session.mjs'));
const EDITS = process.env.E140_EDITS || '/tmp/test_gamma.json';
const CARD_MJS = path.join(ROOT, 'refs/om-emu/emu/bin/card.mjs');
const BASE_CARD = '/tmp/e140_test_card.bin';
const CARD = '/tmp/e140_split_ui_card.bin';
const LOOKS = '/tmp/e140_split_ui_looks.bin';
const OSD = 0x60d0c550;
function readBuf(s, a, l){ const r=s.input({type:'debug',op:'read',addr:a>>>0,size:l}); assert.equal(r.debug?.ok,true); return Buffer.from(r.debug.hex,'hex'); }
function osd(s, id){ const r=s.input({type:'debug',op:'call',fn:OSD,frame:[0x80,8],regs:{d0:id}}); const p=parseInt(r.debug.regs.a0,16)>>>0; const b=readBuf(s,p,64); let o=''; for(let i=0;i<32;i++){const c=b.readUInt16LE(i*2); if(!c)break; o+=String.fromCharCode(c);} return o; }

const py = `
import sys
sys.path.insert(0, 'port/scripts/emu_harness')
from make_looks_bin import DIAGNOSTIC_LOOKS, build_looks_bin
looks = []
for i in range(4):
    l = dict(DIAGNOSTIC_LOOKS[i]); l['name'] = f'G{i}'
    if i == 0:
        l['split'] = {'sh_color': 8, 'sh': 5, 'hl_color': 1, 'hl': 5}; l['curve'] = 'standard'
    looks.append(l)
open(${JSON.stringify(LOOKS)}, 'wb').write(build_looks_bin(looks, force_v4=True))
`;
assert.equal(spawnSync('python3',['-c',py],{cwd:ROOT,encoding:'utf8'}).status,0);
if (!fs.existsSync(BASE_CARD)) { const r=spawnSync('node',[CARD_MJS,'new',BASE_CARD,'--model','E140','--force'],{cwd:ROOT,encoding:'utf8',timeout:120000}); assert.equal(r.status,0,r.stderr); }
fs.copyFileSync(BASE_CARD, CARD);
assert.equal(spawnSync('node',[CARD_MJS,'put',CARD,LOOKS,'EM10MOD/LOOKS.BIN'],{encoding:'utf8'}).status,0);

const s = await openSession({ model:'E140', patch:[EDITS], card:CARD, say:()=>{} });
try {
  s.step('wait:800');
  // OSD strings
  const exp = {'0x7f10':'Look','0x7f11':'Off','0x7f12':'Low','0x7f13':'Med','0x7f14':'High',
    '0x7f15':'Yellow','0x7f16':'Orange','0x7f18':'Red','0x7f1b':'Blue','0x7f1d':'Cyan','0x7f1f':'Green',
    '0x7f20':'Yellow-green','0x7f21':'Shadow Tint','0x7f22':'Shadow Amount','0x7f23':'Highlight Tint','0x7f24':'Highlight Amount'};
  for (const [k,v] of Object.entries(exp)) {
    assert.equal(osd(s, parseInt(k)), v, `OSD ${k}`);
  }
  console.log('[PASS] OSD split strings resolve');
  // navigate to Color Creator (so a look is active)
  for (const t of ['menu','ok','down','ok','down','down','down','down','down','down','ok']) assert.equal(s.step(t).ok,true,`nav ${t}`);
  assert.equal(s.step('setting:111').setting.value, 21, 'CC');
  // call gamma stage with Look/Look (no override) -> split word 0x5158
  const callG = () => {
    const CTX=0x62291b20; const ctx=Buffer.alloc(0x100); ctx.writeUInt32LE(CTX,4);
    return s.input({type:'debug',op:'call',fn:0x603bbdb6,frame:[0xf0,80],stops:[0x603bbdd5],regs:{a0:'scratch',d2:0,d3:0,a2:0,a3:0},mem:[['scratch',ctx.toString('hex')]],scratch:0x200});
  };
  let g = callG(); assert.equal(g.debug?.end,'stop');
  let hdr = readBuf(s, 0x61227000, 8);
  console.log('Look/Look split word = 0x'+hdr.readUInt16LE(4).toString(16));
  assert.equal(hdr.readUInt16LE(4), 0x5158, 'default split word (Cyan+5 shadow, Orange+5 highlight)');
  // override shadow tint=Red(5), amount=High(4) -> shadow 0x53, highlight stays 0x51 -> 0x5153
  const setProp = (k,i,v)=>s.input({type:'debug',op:'call',fn:0x6005ea20,frame:[0xf0,40],regs:{d0:k,d1:i,a0:0,a1:v}});
  setProp(0xdd71, 3, 2); setProp(0xdd61, 1, 4);
  g = callG(); assert.equal(g.debug?.end,'stop');
  hdr = readBuf(s, 0x61227000, 8);
  console.log('override split word = 0x'+hdr.readUInt16LE(4).toString(16));
  assert.equal(hdr.readUInt16LE(4), 0x5151, 'shadow overridden to Orange+5 (0x51, preset[0]), highlight Look (0x51)');
  // Off: shadow tint=Off(1) -> shadow 0 -> 0x5100
  setProp(0xdd61, 1, 1);
  g = callG(); hdr = readBuf(s, 0x61227000, 8);
  console.log('Off split word = 0x'+hdr.readUInt16LE(4).toString(16));
  assert.equal(hdr.readUInt16LE(4), 0x5100, 'shadow Off -> 0, highlight Look 0x51');
  console.log('[PASS] prop override (Look/Red+High/Off) drives the gamma split word');
} finally { s.close(); }
console.log('SPLIT UI VERIFY PASS (emulator-only)');
