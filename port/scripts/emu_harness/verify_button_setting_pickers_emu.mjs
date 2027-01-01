import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSession } from './e140_session.mjs';

const [, , recipe, picker] = process.argv;
const settings = {
  picture: { sid: 111, assignment: 0x4344, up: 6, navigate: 'right', previews: true },
  aspect: { sid: 270, assignment: 0x4346, up: 4, navigate: 'right', previews: true },
  border: { sid: 878, assignment: 0x4347, up: 3, navigate: 'down', previews: false },
};
assert.ok(recipe && Object.hasOwn(settings, picker), 'pass an E140 recipe and picture, aspect, or border');
const { sid, assignment, up, navigate, previews } = settings[picker];
const spec = JSON.parse(readFileSync(recipe, 'utf8'));
const upstream = spec.modules.includes('feature_btn_fn');
const session = await openSession({ model: 'E140', patch: [recipe], say: () => {} });
const step = token => {
  const result = session.step(token);
  assert.ok(result.ok, `${token}: ${result.error}`);
  return result;
};
const value = id => step(`setting:${id}`).setting.value;
const open = () => assert.match(step('rec').gui, /ID_ST_MENU_FUNC_DIRECT/);

function read(address, size) {
  return Buffer.from(step(`read:0x${address.toString(16)}:${size}`).hex, 'hex');
}

function assignmentMoves() {
  if (!upstream) return Array(up).fill('up');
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
  function assign(id) {
    const result = session.input({
      type: 'debug', op: 'call', fn: 0x602c0aaa, frame: [0xc0, 12],
      regs: { d0: id, d1: assignment }, restore: false,
    });
    assert.equal(result.debug?.end, 'return');
    assert.equal(value(id), assignment);
  }

  assign(47);
  open();
  change();
  assert.match(step('EV:88:0').gui, /ID_ST_MENU_FUNC_DIRECT/, 'Fn release leaves the picker open');
  assert.match(step('EV:87:0').gui, /ID_ST_CA_REQ_DISP/, 'assigned Fn press cancels');
  assert.equal(value(sid), accepted);

  if (picker === 'aspect' && upstream) {
    const extraButtons = [[572, 'delete']];
    if (spec.modules.includes('feature_scp_button')) extraButtons.push([573, 'shortcut']);
    for (const [id, key] of extraButtons) {
      assign(id);
      assert.match(step(key).gui, /ID_ST_MENU_FUNC_DIRECT/, `${key} opens the picker`);
      change();
      assert.match(step(key).gui, /ID_ST_CA_REQ_DISP/, `${key} cancels the picker`);
      assert.equal(value(sid), accepted);
    }
  }
  console.log(`PASS: ${picker} assignment, repeat press, OK, and MENU`);
} finally {
  session.close();
}
