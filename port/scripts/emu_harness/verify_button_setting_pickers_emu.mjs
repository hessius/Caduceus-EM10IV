import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSession } from './e140_session.mjs';
import { omEmu } from './om_emu.mjs';

const [, , recipe, picker] = process.argv;
const settings = {
  picture: { sid: 111, assignment: 0x4344, navigate: 'right', previews: true },
  aspect: { sid: 270, assignment: 0x4346, navigate: 'right', previews: true },
  border: { sid: 878, assignment: 0x4347, navigate: 'down', previews: false },
};
assert.ok(recipe && Object.hasOwn(settings, picker), 'pass an E140 recipe and picture, aspect, or border');
const { sid, assignment, navigate, previews } = settings[picker];
const spec = JSON.parse(readFileSync(recipe, 'utf8'));
assert.ok(spec.modules.includes('feature_btn_fn'), 'pass a recipe with upstream Button Function');
let scratch;
let card;
if (picker === 'picture') {
  scratch = mkdtempSync(join(tmpdir(), 'e140-button-picker-'));
  const looks = join(scratch, 'LOOKS.BIN');
  card = join(scratch, 'test.card');
  const generator = fileURLToPath(new URL('../make_starter_looks.py', import.meta.url));
  execFileSync('python3', [generator, '--out', looks]);
  const cardTool = omEmu('emu/bin/card.mjs');
  execFileSync(process.execPath, [cardTool, 'new', card, '--model', 'E140']);
  execFileSync(process.execPath, [cardTool, 'put', card, looks, 'EM10MOD/LOOKS.BIN']);
}
const session = await openSession({ model: 'E140', patch: [recipe], card, say: () => {} });
const step = token => {
  const result = session.step(token);
  assert.ok(result.ok, `${token}: ${result.error}`);
  return result;
};
const value = id => step(`setting:${id}`).setting.value;
const open = () => assert.match(step('rec').gui, /ID_ST_MENU_FUNC_DIRECT/);

function set(id, setting) {
  const result = session.input({
    type: 'debug', op: 'call', fn: 0x602c0aaa, frame: [0xc0, 12],
    regs: { d0: id, d1: setting }, restore: false,
  });
  assert.equal(result.debug?.end, 'return');
}

function read(address, size) {
  return Buffer.from(step(`read:0x${address.toString(16)}:${size}`).hex, 'hex');
}

function assignmentMoves() {
  const query = session.input({ type: 'debug', op: 'call', fn: 0x602c9604, regs: { d0: 48 } });
  assert.ok(query.debug?.ok, 'read REC validator from the firmware');
  const record = read(Number(query.debug.regs.a0), 16);
  const choices = read(record.readUInt32LE(4), record.readUInt16LE(12));
  const options = Array.from({ length: choices.length / 2 }, (_, i) => choices.readUInt16LE(i * 2));
  const selected = options.indexOf(value(48));
  const target = options.indexOf(assignment);
  assert.ok(selected >= 0 && target >= 0, 'REC validator offers the picker');
  const down = (target - selected + options.length) % options.length;
  const up = options.length - down;
  return down <= up ? Array(down).fill('down') : Array(up).fill('up');
}

try {
  step('wait:800');
  const moves = assignmentMoves();
  for (const token of [
    'menu', 'left', 'down', 'down', 'down', 'down', 'right',
    ...(spec.modules.includes('feature_menu_a2') ? ['down'] : []), 'down', 'right',
    'ok', 'down', 'down', 'right', ...moves, 'ok',
  ]) step(token);
  assert.equal(value(48), assignment);
  let live = false;
  for (let i = 0; i < 5 && !live; i++) live = step('menu').gui.includes('ID_ST_CA_REQ_DISP');
  assert.ok(live, 'leave Button Function');

  if (picker === 'picture') {
    assert.equal(value(111), 1, 'start in Natural with the looks card mounted');
    for (const cancel of ['menu', 'rec']) {
      open();
      for (let i = 0; i < 10 && value(111) !== 3; i++) step('right');
      assert.equal(value(111), 3, 'preview Monochrome');
      assert.match(step(cancel).gui, /ID_ST_CA_REQ_DISP/);
      assert.equal(value(111), 1, `${cancel} restores Natural without falling back`);
    }
  }
  const starting = value(sid);
  const change = () => {
    step(navigate);
    if (picker === 'picture') step(navigate);
  };
  open();
  change();
  if (previews) assert.notEqual(value(sid), starting);
  assert.match(step('rec').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(sid), starting, 'second press cancels the selected value');

  open();
  change();
  assert.match(step('ok').gui, /ID_ST_CA_REQ_DISP/);
  const accepted = value(sid);
  assert.notEqual(accepted, starting, 'OK applies the selected value');

  open();
  change();
  assert.match(step('menu').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(sid), accepted, 'MENU cancels the selected value');
  set(47, assignment);
  assert.equal(value(47), assignment);
  open();
  change();
  assert.match(step('EV:88:0').gui, /ID_ST_MENU_FUNC_DIRECT/, 'Fn release leaves the picker open');
  assert.match(step('EV:87:0').gui, /ID_ST_CA_REQ_DISP/, 'assigned Fn press cancels');
  assert.equal(value(sid), accepted);

  if (picker === 'aspect') {
    const extraButtons = [[572, 'delete']];
    if (spec.modules.includes('feature_scp_button')) extraButtons.push([573, 'shortcut']);
    for (const [id, key] of extraButtons) {
      set(id, assignment);
      assert.equal(value(id), assignment);
      assert.match(step(key).gui, /ID_ST_MENU_FUNC_DIRECT/, `${key} opens the picker`);
      change();
      assert.match(step(key).gui, /ID_ST_CA_REQ_DISP/, `${key} cancels the picker`);
      assert.equal(value(sid), accepted);
    }
  }
  if (picker === 'picture') {
    // Verify cancellation restores the previewed filter's type as well as Pop Art II.
    const result = session.input({
      type: 'debug', op: 'call', fn: 0x60ccc1f5, frame: [0xa0, 20],
      regs: { d0: 111, d1: 8 }, restore: false,
    });
    assert.equal(result.debug?.end, 'return');
    set(363, 2);
    set(366, 1);
    assert.deepEqual([111, 363, 366].map(value), [8, 2, 1]);
    for (const cancel of ['menu', 'rec']) {
      open();
      for (let i = 0; i < 3; i++) step('right');
      assert.equal(value(366), 2, 'preview writes another ART filter type');
      assert.match(step(cancel).gui, /ID_ST_CA_REQ_DISP/);
      assert.deepEqual([111, 363, 366].map(value), [8, 2, 1], `${cancel} restores both types`);
    }
    open();
    for (let i = 0; i < 3; i++) step('right');
    assert.match(step('ok').gui, /ID_ST_CA_REQ_DISP/);
    assert.equal(value(366), 2, 'OK keeps the chosen type');

    step('switch:mode_dial=3');
    assert.match(step('wait:2500').gui, /ID_ST_ART_SELECT_MODE/, 'turning the dial opens the native ART selector');
    step('s1');
    step('wait:500');
    step('menu');
    step('wait:500');
    step('menu');
    step('wait:3500');
    const filter = value(280);
    assert.ok(filter >= 69, 'ART dial position');
    const artTypes = [363, 364, 365, 366, 367, 368, 369, 468, 595, 661, 663, 1454];
    const before = artTypes.map(value);
    open();
    step('right');
    const preview = artTypes.map(value);
    assert.notDeepEqual(preview, before, 'ART dial previews a different type');
    assert.match(step('menu').gui, /ID_ST_CA_REQ_DISP/);
    assert.deepEqual(artTypes.map(value), before, 'ART dial cancels the type change');
    open();
    step('right');
    assert.match(step('ok').gui, /ID_ST_CA_REQ_DISP/);
    assert.deepEqual(artTypes.map(value), preview, 'ART dial keeps the confirmed type');
    assert.equal(value(280), filter, 'ART dial preserves the selected filter');
  }
  console.log(`PASS: ${picker} assignment, repeat press, OK, and MENU`);
} finally {
  session.close();
  if (scratch) rmSync(scratch, { recursive: true, force: true });
}
