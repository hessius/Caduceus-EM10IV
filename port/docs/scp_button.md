# SCP button: a real Off, Toggle SCP on more buttons, Screenshot on Delete / SCP (`--scp-button`)

Status: **emulator-only** on v0.5.2. An earlier version (own value, on v0.5.2-rc2) was part of a build that worked on the author's camera;
its single points were not reported one by one. Off by default; needs `--scp-toggle`, whose code and value `0x7C0A` it uses.

## Use
Custom Menu B > Button Function.

- **SCP button:** stands on **Toggle SCP** from the start. **Off** really switches it off; it still closes an open panel.
- **Toggle SCP** can also be chosen for the right and down arrows (as direct functions) and L-Fn. The arrows only open the panel, because
  they move inside the open one.
- **Screenshot** (with `--screenshot`) can also be chosen for Delete and SCP. They take one in live view, in the Super Control Panel and in
  menus. In playback, in the erase question and in movie mode both keep their normal job. A menu page that uses Delete itself does not get
  it while Delete is set to Screenshot.

## How it works
| What | Where |
|---|---|
| Setting 573 (SCP button) | the stock value 3200 keeps its meaning (opens the panel) and is called Toggle SCP; `0x7C0E` = Off, swallowed in `bf_dispatch`. No stored setting changes |
| Its texts | its picker and page tables start two rows before the shared ones (3200 = Toggle SCP, `0x7C0E` = Off); the first row of a value counts |
| Arrows | function table row `0x60f25b08` (15132 LIVE_GUIDE, action 22, in no value list and no menu table of E140) has the value `0x7C0A`; jump table slot `0x60f34f24` -> `bf_scp_act`, which runs the SCP button's press handler `0x60cec66f` (a0 = CA, a1 = event record) |
| Checks before it | record `0x60f2c560`, list and count at `+16`: photo session, dark frame, preview held, multi-exposure saving, display changing, picture being taken, camera off. The handler has its own checks |
| L-Fn | one more row in `bf_fnkeys` (event `0x01000058`, setting 56); then as on the other buttons |
| Settings 51, 53, 56 | `feature_lens_corr.value_lists` adds the value; picker pages 4, 3, 5 and page rows use the tables of `feature_btn_fn`. Needs `--lens-corr` or `--screenshot`, which write these lists |
| Screenshot | key codes Delete `0x0084` (setting 572), SCP `0x1224` (573) in `shot.c`. Only while the GUI super state `0x61fb1df1` is 1, 2, 4 or 17 (live view, live view with a value, live menus, menu); playback is 6, the erase question 3 |

No new RAM. Stock places: `scp_button_sites` in `port/config/e140.json`. A firmware without this option does not know `0x7C0E`: the SCP
button then opens the panel as usual.

## Test
`node port/scripts/emu_harness/verify_scp_button_emu.mjs` (about a minute; `SCP_SHOTS=folder` keeps the menu pictures). AEL/AFL and L-Fn
are not wired in om-emu: there only the setting, the lists and the texts are checked.

## To check on a camera
1. SCP button without a change in the menu: opens and closes the panel. Off: nothing.
2. Toggle SCP on Delete, movie button, magnifier, AEL/AFL, the arrows, and L-Fn on a lens that has it: opens, closes, ten times quickly.
3. Screenshot on Delete: live view, a menu, the open panel. Then playback: Delete still erases. Also right after a picture, while it is shown.
4. Movie mode: Toggle SCP on another button; Delete and SCP on Screenshot do their normal job.
