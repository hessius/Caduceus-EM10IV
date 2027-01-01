# Assignable stills pickers

Use `--button-pickers` in a layout v2 release build with Button Function enabled. This adds Picture Mode and Aspect Ratio, plus Photo Border when the Border module is enabled.

In Button Function, assign a picker and press its button in stills live view. OK applies the selection. MENU or a second press of the assigned button cancels it. Picture Mode and Aspect Ratio restore the original setting after a cancelled preview. Photo Border discards the pending selection.

The E-M10 IV camera test covered all three actions with Panasonic aperture-ring support enabled. The tested v0.5.3 build omits the optional USB charging modules. The full v0.5.3 module set plus the pickers exceeds Section 1 capacity.

Run the emulator checks with a generated recipe that includes all three pickers.

```sh
for picker in picture aspect border; do
  node port/scripts/emu_harness/verify_button_setting_pickers_emu.mjs /path/to/edits.json "$picker"
done
```
