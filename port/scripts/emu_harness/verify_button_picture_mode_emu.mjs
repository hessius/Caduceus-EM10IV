import assert from 'node:assert/strict';
import { openSession } from '../../../refs/om-emu/emu/host/session.mjs';

const recipe = process.argv[2];
assert.ok(recipe, 'pass an E140 Picture Mode button edits.json');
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
  assert.match(press.gui, /ID_ST_ANIMATION/, JSON.stringify(press.hits?.map(h => [h.regs.pc,h.regs.d0,h.regs.d2])));
  step('trace:off');
  // Supply the stock display callback that this E140 emulator session omits.
  const result = session.input({
    type: 'debug', op: 'call', fn: 0x60e9c771, frame: [0, 0],
    regs: { d0: 84 }, restore: false,
  });
  assert.equal(result.debug?.end, 'return');
  assert.match(step('wait:700').gui, /ID_ST_MENU_FUNC_DIRECT/);
};

try {
  step('wait:800');
  assert.equal(value(111), 1);
  assert.equal(value(48), 44);

  // Custom Menu B → Button Function → REC → Picture Mode.
  for (const token of [
    'menu', 'left', 'down', 'down', 'down', 'down', 'right', 'down', 'right',
    'ok', 'down', 'down', 'right', 'up', 'up', 'up', 'ok',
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
  assert.equal(value(111), 2);
  assert.match(step('ok').gui, /ID_ST_CA_REQ_DISP/);
  assert.equal(value(111), 2, 'OK keeps the selected picture mode');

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
  console.log('PASS: Button Function assignment, REC opens picker, OK applies, MENU restores ART variation');
} finally {
  session.close();
}
