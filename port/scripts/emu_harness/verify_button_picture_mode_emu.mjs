import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSession } from '../../../refs/om-emu/emu/host/session.mjs';

const recipe = process.argv[2];
assert.ok(recipe, 'pass an E140 Picture Mode button edits.json');
const assignmentList = JSON.parse(readFileSync(recipe, 'utf8')).edits
  .find(edit => edit.addr === '0x604cd57c');
assert.ok(assignmentList, 'recipe includes the Button Function list');
const newerActions = ['4543', '4643', '4743'].filter(value =>
  assignmentList.new.match(/.{4}/g).includes(value)).length;
const session = await openSession({ model: 'E140', patch: [recipe], say: () => {} });
const step = token => {
  const result = session.step(token);
  assert.ok(result.ok, `${token}: ${result.error}`);
  return result;
};
const value = sid => step(`setting:${sid}`).setting.value;
const set = (sid, option) => {
  const result = session.input({
    type: 'debug', op: 'call', fn: 0x602c0aaa, frame: [0xc0, 12],
    regs: { d0: sid, d1: option }, restore: false,
  });
  assert.equal(result.debug?.end, 'return');
};
const openPicker = () => {
  step('wait:500');
  step('trace:0x60cc5175,0x60cc527e,0x60ccac45,0x60cdc029,0x60dce6da');
  const press = step('rec');
  assert.match(press.gui, /ID_ST_MENU_FUNC_DIRECT/, JSON.stringify(press.hits?.map(h => [h.regs.pc,h.regs.d0,h.regs.d2])));
  step('trace:off');
};

try {
  step('wait:800');
  assert.equal(value(111), 1);
  assert.equal(value(48), 44);

  // Custom Menu B → Button Function → REC → Picture Mode.
  for (const token of [
    'menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right',
    'ok', 'down', 'down', 'right', ...Array(3 + newerActions).fill('up'), 'ok',
  ]) step(token);
  assert.equal(value(48), 0x4344);
  let liveView = false;
  for (let i = 0; i < 5; i++) {
    if (step('menu').gui.includes('ID_ST_CA_REQ_DISP')) {
      liveView = true;
      break;
    }
  }
  assert.ok(liveView, 'leave the assignment menu');

  openPicker();
  assert.equal(value(111), 1, 'opening preserves the current picture mode');
  step('right');
  step('right');
  const selected = value(111);
  assert.notEqual(selected, 1);
  assert.match(step('ok').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(111), selected, 'OK keeps the selected picture mode');

  set(111, 100);
  set(363, 2);
  assert.equal(value(111), 8);
  assert.equal(value(363), 2);
  openPicker();
  assert.equal(value(111), 8);
  assert.equal(value(363), 2);
  for (let i = 0; i < 3 && value(111) === 8; i++) step('right');
  assert.notEqual(value(111), 8, 'preview a different mode before cancelling');
  assert.match(step('menu').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(111), 8, 'MENU restores the original ART filter');
  assert.equal(value(363), 2, 'MENU restores the original ART variation');
  openPicker();
  assert.equal(value(111), 8, 'reopen after cancellation');
  assert.match(step('ok').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(363), 2, 'OK without a change preserves the ART variation');
  openPicker();
  for (let i = 0; i < 3 && value(111) === 8; i++) step('right');
  assert.notEqual(value(111), 8, 'preview a different mode before pressing REC again');
  assert.match(step('rec').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(111), 8, 'second REC press restores the original ART filter');
  assert.equal(value(363), 2, 'second REC press restores the original ART variation');

  // The E140 emulator exposes these through its GUI event map.
  for (const [sid, event] of [[47, 87], [49, 89]]) {
    openPicker();
    assert.match(step(`EV:${event}:0`).gui, /ID_ST_MENU_FUNC_DIRECT/,
      'unassigned Fn press leaves the picker open');
    set(sid, 0x4344);
    assert.match(step(`EV:${event + 1}:0`).gui, /ID_ST_MENU_FUNC_DIRECT/,
      'Fn release leaves the picker open');
    assert.match(step(`EV:${event}:0`).gui, /ID_ST_CA_REQ_DISP/,
      'assigned Fn press cancels the picker');
  }
  console.log('PASS: Button Function assignment, REC reopens picker, OK applies, MENU and assigned shortcuts cancel');
} finally {
  session.close();
}
