import assert from 'node:assert/strict';
import { openSession } from '../../../refs/om-emu/emu/host/session.mjs';

const [, , recipe, picker] = process.argv;
const settings = {
  aspect: { sid: 270, assignment: 0x4346, up: 4, navigate: 'right', previews: true },
  border: { sid: 878, assignment: 0x4347, up: 3, navigate: 'down', previews: false },
};
assert.ok(recipe && Object.hasOwn(settings, picker), 'pass an E140 recipe and aspect or border');
const { sid, assignment, up, navigate, previews } = settings[picker];
const session = await openSession({ model: 'E140', patch: [recipe], say: () => {} });
const step = token => {
  const result = session.step(token);
  assert.ok(result.ok, `${token}: ${result.error}`);
  return result;
};
const value = id => step(`setting:${id}`).setting.value;
const open = () => assert.match(step('rec').gui, /ID_ST_MENU_FUNC_DIRECT/);

try {
  step('wait:800');
  for (const token of [
    'menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right',
    'ok', 'down', 'down', 'right', ...Array(up).fill('up'), 'ok',
  ]) step(token);
  assert.equal(value(48), assignment);
  let live = false;
  for (let i = 0; i < 5 && !live; i++) live = step('menu').gui.includes('ID_ST_CA_REQ_DISP');
  assert.ok(live, 'leave Button Function');

  const starting = value(sid);
  open();
  step(navigate);
  if (previews) assert.notEqual(value(sid), starting);
  assert.match(step('rec').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(sid), starting, 'second press cancels the selected value');

  open();
  step(navigate);
  assert.match(step('ok').gui, /ID_ST_CA_REQ_DISP/);
  const accepted = value(sid);
  assert.notEqual(accepted, starting, 'OK applies the selected value');

  open();
  step(navigate);
  assert.match(step('menu').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(sid), accepted, 'MENU cancels the selected value');
  const fn = session.input({
    type: 'debug', op: 'call', fn: 0x602c0aaa, frame: [0xc0, 12],
    regs: { d0: 47, d1: assignment }, restore: false,
  });
  assert.equal(fn.debug?.end, 'return');
  open();
  step(navigate);
  assert.match(step('EV:88:0').gui, /ID_ST_MENU_FUNC_DIRECT/, 'Fn release leaves the picker open');
  assert.match(step('EV:87:0').gui, /ID_ST_CA_REQ_DISP/, 'assigned Fn press cancels');
  assert.equal(value(sid), accepted);
  console.log(`PASS: ${picker} assignment, repeat press, OK, and MENU`);
} finally {
  session.close();
}
