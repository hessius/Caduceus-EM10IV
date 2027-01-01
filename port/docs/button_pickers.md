# Assignable stills pickers

Use `--button-pickers` in a layout v2 release build with Button Function enabled. This adds Picture Mode and Aspect Ratio, plus Photo Border when the Border module is enabled.

In Button Function, assign a picker and press its button in stills live view. OK applies the selection. MENU or a second press of the assigned button cancels it. Picture Mode restores the original mode and ART types after a cancelled preview. Aspect Ratio restores the original ratio, and Photo Border discards the pending selection. Turning the mode dial to ART opens the camera’s full ART selector. After choosing a filter and returning to live view, the Picture Mode shortcut switches types within that filter, such as Pop Art I and II.

**Camera-tested:** The initial v0.5.3 picker build worked on an E-M10 IV with Panasonic aperture-ring support enabled. That build omitted optional USB charging modules to fit Section 1.

**Build audit:** The v0.5.4 test configuration fits the pickers and USB charging together with `--sec1-ext2`.

Run the emulator checks with [om-emu v2026.12.28.2 or later](om_emu.md) and a generated recipe that includes all three pickers.

```sh
for picker in picture aspect border; do
  node port/scripts/emu_harness/verify_button_setting_pickers_emu.mjs /path/to/edits.json "$picker"
done
```
