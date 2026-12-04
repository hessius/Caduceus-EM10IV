// Drop-in vitest file for upstream caduceus-ep7/webapp/tests/em10iv-target.test.ts
import { describe, expect, it } from 'vitest';
import { decodeLooksBin, encodeLooksBin } from '../src/format';
import { blankLook, parsePack } from '../src/pack';
import { targetById } from '../src/targets';
import { em10iv } from '../src/targets/em10iv';
import libraryJson from '../src/data/packs/standard-1.0.json';

const LIB = parsePack(libraryJson);
const hex = (b: Uint8Array | string) => Buffer.from(b as Uint8Array).toString('hex');

describe('E-M10 IV export target', () => {
  it('is selectable and exports EM10MOD/LOOKS.BIN in the shared format', () => {
    expect(targetById('em10iv-caduceus').id).toBe('em10iv-caduceus');
    expect(targetById('em10iv-caduceus').status).toBe('ready');
    const files = em10iv.export(LIB);
    expect(files.map((f) => f.name)).toEqual(['EM10MOD/LOOKS.BIN']);
    expect(hex(files[0].data)).toBe(hex(encodeLooksBin(LIB)));
  });

  it('round-trips through the shared decoder without losing supported fields', () => {
    const bin = em10iv.export(LIB)[0].data as Uint8Array;
    const back = decodeLooksBin(bin);
    expect(back.looks.length).toBe(LIB.looks.length);
    const l0 = LIB.looks[0];
    const r0 = back.looks[0];
    expect(r0.name).toBe(l0.name);
    expect(r0.hue).toEqual(l0.hue);
    expect(r0.sat).toEqual(l0.sat);
    expect(r0.light).toEqual(l0.light);
    expect(r0.tone).toEqual(l0.tone);
    expect(r0.matrix).toEqual(l0.matrix);
  });

  it('reports invalid looks and accepts the standard library', () => {
    expect(em10iv.supports(LIB.looks[0])).toBe(true);
    const bad = blankLook('colour', 'Bad');
    bad.hue[0] = 9;
    expect(em10iv.supports(bad)).toMatch(/hue/i);
    expect(em10iv.supports(blankLook('mono', 'Acros'))).toMatch(/monochrome/i);
  });
});
