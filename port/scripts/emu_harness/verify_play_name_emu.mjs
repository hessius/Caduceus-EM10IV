// feature_play_name in om-emu (testPlayName in test_em10iv_emu.mjs): node verify_play_name_emu.mjs EDITS.json
// om-emu answers getStillInfo at the wrapper 0x60781ebb (S-PLAYCOMP), so hook A never runs here: (1) INFO through pn_b keeps
// the stock id and leaves an uncached block at P+44, disarmed; (2) pn_parse on comment bytes; (3) hook A's effect injected
// at a debug stop inside B's stock call (0x60d2b3a5) -> pn_b returns 0x7ff2, shown = name, osd_string_get(0x7ff2) = block+40.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const edits=process.argv[2];
const meta=JSON.parse(fs.readFileSync(edits,'utf8')).play_name;
const { openSession } = await import(new URL('../../../refs/om-emu/emu/host/session.mjs', import.meta.url).pathname);
const stopQueue=[], stopReads=[];
const s = await openSession({ model:'E140', patch:[edits], say:()=>{}, atStop:(rec)=>{ if (rec?.token?.startsWith('read:')) { const m=/"hex":"([0-9a-f]+)"/.exec(JSON.stringify(rec)); stopReads.push(m?m[1]:JSON.stringify(rec).slice(0,300)); } return stopQueue.shift() ?? 'resume'; }, out:path.join(os.tmpdir(),'e140_play_name') });
const st=(t)=>{ const r=s.step(t); if(!r.ok) throw new Error(`${t}: ${JSON.stringify(r).slice(0,400)}`); return r; };
const h=(x)=>'0x'+(x>>>0).toString(16);
const rd=(a,n)=>Buffer.from(st(`read:${h(a)}:${n}`).hex,'hex');
const reg=(r,k)=>Number(r[k]??r.regs?.[k]);
const u16s=(b)=>{let o='';for(let i=0;i<b.length;i+=2){const c=b.readUInt16LE(i);if(!c)break;o+=String.fromCharCode(c);}return o;};
const res=[]; const ok=(c,m)=>{res.push([!!c,m]); console.log(c?'ok  ':'FAIL',m);};
for (const k of ['wait:1500','s1','s2','wait:1500','play','wait:800']) st(k);
// 1. INFO through pn_b: om-emu answers the still info itself (hook A never runs), so the stock id stays
st(`trace:${meta.pn_b},0x60d290f2`);
let r=st('info'); const hits=r.hits||[];
const pb=hits.filter(x=>Number(x.regs?.pc)===Number(meta.pn_b)), rs=hits.filter(x=>Number(x.regs?.pc)===0x60d290f2);
ok(pb.length>=1 && rs.length>=1, `pn_b ran (${pb.length}) and resumed (${rs.length})`);
const stockId = rs.length ? Number(rs[0].regs.d0)&0xffff : -1;
ok(stockId>=0 && stockId!==0x7ff2, `INFO without a name keeps the stock id ${h(stockId)}`);
st('trace:off');
const P=reg(st(`call:${meta.p_get}`),'a0'); const B=rd(P+44,4).readUInt32LE(0);
ok(P && B>=0xa27f3500 && B<0xa27f8000, `block at P+44 = ${h(B)} (uncached pool 3)`);
ok(rd(B,2).readUInt16LE(0)===0, 'block disarmed after pn_b');
// 2. pn_parse on comment bytes in a scratch uncached block
const D=reg(st('call:0x60022804:d0=128'),'a0'); ok(D, `scratch block ${h(D)}`);
const parse=(text, count)=>{ const b=Buffer.alloc(8+text.length); b.write('ASCII\0\0\0','latin1'); b.write(text,8,'latin1');
  st(`write:${h(B)}=${'00'.repeat(40)}`); st(`write:${h(D)}=${b.toString('hex')}`);
  st(`call:${meta.pn_parse}:d0=${count??b.length},a0=${h(D)},a1=${h(B)}`);
  return { valid: rd(B+2,2).readUInt16LE(0), name: u16s(rd(B+4,32)) }; };
let p=parse('Caduceus 0.5.2-test1|Portra 400|Gr2 Ha3r* Sh1 Nf0     ');
ok(p.valid===1 && p.name==='Portra 400', `new format -> ${JSON.stringify(p)}`);
p=parse('Caduceus Kodachrome 64      '); ok(p.valid===1 && p.name==='Kodachrome 64', `old format -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2|FifteenCharNameXYZ|x'); ok(p.valid===1 && p.name==='FifteenCharName', `15-char cap -> ${JSON.stringify(p)}`);
p=parse('OLYMPUS DIGITAL CAMERA         '); ok(p.valid===0 && p.name==='', `no prefix -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2||Gr1'); ok(p.valid===0, `empty name -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2|Portra 400|x', 20); ok(p.valid===1 && p.name==='0.5', `count bound (20 B: only "Caduceus 0.5" read) -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2|Vivid|CC V+1 H-2 S0   '); ok(p.valid===1 && p.name==='Vivid CC', `Color Creator marker -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2|FifteenCharName|CC V0 H0 S0'); ok(p.valid===1 && p.name==='FifteenCharN CC', `marker keeps 15 chars -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2|Portra Warm 400|CC V0 H0 S0'); ok(p.valid===1 && p.name==='Portra Warm CC', `no double space after the cut -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2|CC V|Gr2 Ha1r Sh1'); ok(p.valid===1 && p.name==='CC V', `ART look without a CC item is unchanged -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2||CC V0 H0 S0'); ok(p.valid===0, `empty name with CC item -> ${JSON.stringify(p)}`);
p=parse('Caduceus 0.5.2|Vivid|CC V0', 32); ok(p.valid===1 && p.name==='Vivid', `count bound cuts the CC item -> ${JSON.stringify(p)}`);
// 3. pn_b end to end with hook A's effect injected inside the stock call (after the getter returns, 0x60d2b3a5)
for (const k of ['info','wait:300','info','wait:300']) st(k);   // cycle the INFO views back to the detail view
const name=Buffer.from('Portra 400\0','utf16le').toString('hex');
stopQueue.push(`read:${h(B)}:2`, `write:${h(B+2)}=0100${name}`, 'break:off', `trace:0x60d290f2`, 'resume');
st('break:0x60d2b3a5'); r=st('info');
// armed: pn_b sets d3 (the block) only after get_tid and the armed store, and copies only with d3 set: 0x7ff2 below proves both
let r2=st('wait:300'); const hh=[...(r.hits||[]),...(r2.hits||[])].filter(x=>Number(x.regs?.pc)===0x60d290f2);
ok(hh.length && (Number(hh[0].regs.d0)&0xffff)===0x7ff2, `pn_b returns 0x7ff2 when A found a name (${hh.length && h(hh[0].regs.d0)})`);
ok(u16s(rd(B+40,32))==='Portra 400', `shown = ${JSON.stringify(u16s(rd(B+40,32)))}`);
st('trace:off');
const a=reg(st('call:0x60d0c550:d0=0x7ff2'),'a0'); ok(a===B+40, `osd_string_get(0x7ff2) -> ${h(a)} (block+40)`);
console.log(res.every(x=>x[0])?'PLAY_NAME PASS':'PLAY_NAME FAIL');
s.close();
process.exit(res.every(x=>x[0])?0:1);
