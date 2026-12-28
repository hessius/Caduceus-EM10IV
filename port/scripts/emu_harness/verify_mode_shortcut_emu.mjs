import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSession } from '../../../refs/om-emu/emu/host/session.mjs';

const recipe = process.argv[2];
const assignmentList = recipe && JSON.parse(readFileSync(recipe, 'utf8')).edits
  .find(edit => edit.addr === '0x604cd57c');
const extraPickerCount = assignmentList?.new.match(/.{4}/g).includes('4643') ? 2 : 0;
const buttonMenu = ['menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right', 'ok'];
const value = sid => step(`setting:${sid}`).setting.value;
const session = await openSession({ model: 'E140', patch: recipe ? [recipe] : [], say: () => {} });
const step = token => {
  const result = session.step(token);
  assert.ok(result.ok, `${token}: ${result.error}`);
  return result;
};

function leaveMenu() {
  for (let i = 0; i < 5; i++) {
    if (step('menu').gui.includes('ID_ST_CA_REQ_DISP')) return;
  }
  assert.fail('return to shooting after assigning an action');
}

function verifyOpen(key) {
  step('trace:0x60cec933,0x60dce6f0:stack=4');
  const result = step(key);
  assert.match(result.gui, /ID_ST_MENU_DTL_SCP/);
  assert.ok(result.hits.some(hit =>
    Number(hit.regs.pc) === 0x60cec933 && Number(hit.regs.d0) === 0x5704),
    'stock Shortcut handler selects the direct-menu application state');
  assert.ok(result.hits.some(hit =>
    Number(hit.regs.pc) === 0x60dce6f0 &&
    Number(hit.stack[2]) === 183 && Number(hit.stack[3]) === 3),
    'application posts the stock Shortcut request and payload');
  step('trace:off');
}

try {
  assert.match(step('wait:800').gui, /ID_ST_CA_REQ_DISP/);
  verifyOpen('shortcut');
  assert.match(step('menu').gui, /ID_ST_MENU$/);
  assert.match(step('menu').gui, /ID_ST_CA_REQ_DISP/);
  if (process.argv.includes('--assign')) {
    for (const token of [...buttonMenu, 'down', 'down', 'right', ...Array(3 + extraPickerCount).fill('up'), 'ok']) step(token);
    assert.equal(value(48), 0x4345);
    leaveMenu();
    for (let i = 0; i < 2; i++) {
      verifyOpen('rec');
      assert.match(step('rec').gui, /ID_ST_CA_REQ_DISP/,
        'pressing the assigned button again closes Mode Menu');
    }
    verifyOpen('rec');
    assert.match(step('menu').gui, /ID_ST_MENU$/);
    assert.match(step('menu').gui, /ID_ST_CA_REQ_DISP/);

    // E140 does not expose these physical controls in OM-Emu.
    for (const [sid, press] of [[47, 87], [49, 89]]) {
      verifyOpen('rec');
      assert.match(step(`EV:${press}:0`).gui, /ID_ST_MENU_DTL_SCP/,
        'an unassigned button does not close Mode Menu');
      const assignment = session.input({
        type: 'debug', op: 'call', fn: 0x602c0aaa, frame: [0xc0, 12],
        regs: { d0: sid, d1: 0x4345 }, restore: false,
      });
      assert.equal(assignment.debug?.end, 'return');
      assert.match(step(`EV:${press + 1}:0`).gui, /ID_ST_MENU_DTL_SCP/,
        'a key release does not close Mode Menu');
      assert.match(step(`EV:${press}:0`).gui, /ID_ST_CA_REQ_DISP/);
    }
  }
  if (process.argv.includes('--remap')) {
    const ael = value(47);
    const rec = value(48);
    for (const token of [...buttonMenu, 'down', 'down', 'down', 'right', ...Array(2 + extraPickerCount).fill('up'), 'ok']) step(token);
    assert.equal(value(571), 0x4344, 'Shortcut stores its own Picture Mode assignment');
    assert.equal(value(47), ael, 'Shortcut assignment preserves AEL');
    assert.equal(value(48), rec, 'Shortcut assignment preserves REC');
    leaveMenu();

    for (let i = 0; i < 2; i++) {
      step('wait:500');
      assert.match(step('shortcut').gui, /ID_ST_MENU_FUNC_DIRECT/);
      const startingMode = value(111);
      step('right');
      step('right');
      assert.notEqual(value(111), startingMode);
      assert.match(step('shortcut').gui, /ID_ST_CA_REQ_DISP/);
      assert.equal(value(111), startingMode);
    }
  }
  console.log('PASS: E140 Shortcut controls and requested assignments');
} finally {
  session.close();
}
