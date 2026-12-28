import assert from 'node:assert/strict';
import { openSession } from '../../../refs/om-emu/emu/host/session.mjs';

const recipe = process.argv[2];
const session = await openSession({ model: 'E140', patch: recipe ? [recipe] : [], say: () => {} });
const step = token => {
  const result = session.step(token);
  assert.ok(result.ok, `${token}: ${result.error}`);
  return result;
};

try {
  assert.match(step('wait:800').gui, /ID_ST_CA_REQ_DISP/);
  step('trace:0x60cec933,0x60dce6f0:stack=4');

  const shortcut = step('shortcut');
  assert.match(shortcut.gui, /ID_ST_MENU_DTL_SCP/);
  assert.ok(shortcut.hits.some(hit =>
    Number(hit.regs.pc) === 0x60cec933 && Number(hit.regs.d0) === 0x5704),
  'stock Shortcut handler selects the direct-menu application state');
  assert.ok(shortcut.hits.some(hit =>
    Number(hit.regs.pc) === 0x60dce6f0 &&
    Number(hit.stack[2]) === 183 && Number(hit.stack[3]) === 3),
  'application posts the stock Shortcut request and payload');

  assert.match(step('menu').gui, /ID_ST_MENU$/);
  assert.match(step('menu').gui, /ID_ST_CA_REQ_DISP/);
  console.log('PASS: Stock E140 Shortcut opens its native menu and returns to live view');
} finally {
  session.close();
}
