# Button function "SCP", and Screenshot on Delete / SCP (`feature_btn_fn`, `feature_screenshot`)

Status: **emulator-only**, not on a camera yet. Asked for by the user on 2026-12-27.

## Use
Custom Menu B > Button Function. **SCP** (Super Control Panel) is a choice of AEL/AFL, magnifier, movie button, Delete, the right and down
arrows (as direct functions) and L-Fn. One press opens the panel, the next press closes it (the arrows move inside the open panel instead).
In movie standby it opens the screen that the SCP button opens there.

The SCP button itself stands on **SCP** from the start. **Off** now really switches it off (it still closes an open panel).

**Screenshot** can now be chosen for Delete and SCP too. They take one in live view, in the Super Control Panel and in menus. In playback, in the
erase question and in movie mode both keep their normal job. A menu page that uses Delete itself does not get it while Delete is set to Screenshot.

## How it works
| What | Where |
|---|---|
| Value `0x7C0A` = SCP | function table row `0x60f25b08` (15132 LIVE_GUIDE, action 22, in no value list and no menu table of E140) now has this value |
| Action 22 | jump table slot `0x60f34f24` -> `bf_scp_act`: runs the SCP button's own press handler `0x60cec66f` (a0 = CA, a1 = event record) |
| Checks before it | record `0x60f2c560`: list and count at `+16` -> photo session, dark frame, preview held, multi-exposure saving, display changing, picture being taken, camera off. The handler has its own checks |
| SCP button (setting 573) | stock value 3200 keeps its meaning (stock: opens the panel) and is now called SCP; `0x7C0B` = Off, swallowed. No stored setting changes |
| Its texts | its picker and page tables start two rows earlier than the shared ones (3200 = SCP, `0x7C0B` = Off); the first row of a value counts |
| Closing | CA state `0x5704`: the press of a button set to SCP goes on as the SCP button's press `0x0100008a` (`bf_dispatch`) |
| Settings 51, 53, 56 | `feature_lens_corr.value_lists` adds the value; picker pages 4, 3, 5 and page rows use the tables of `feature_btn_fn` |
| Screenshot | key codes Delete `0x0084` (setting 572), SCP `0x1224` (573), seen at `0x602d70b4` in om-emu. These two only while the GUI super state `0x61fb1df1` is 1, 2, 4 or 17 (live view, live view with a value, live menus, menu); playback is 6, the erase question 3 |

No new state bytes: the latch bits 2 and 3 of `P+252` (swallowed press), used only with MySet recall before, are now used in every build.
Stock places: `scp_button_sites` in `port/config/e140.json`. Code: Section 1 extension, about 440 B more than 0.9.0A.

## Test
`E140_EDITS=<edits.json> node port/scripts/emu_harness/verify_scp_button_emu.mjs` (about a minute; `SCP_SHOTS=folder` keeps the menu pictures).

## To check on a camera
1. SCP button without a change in the menu: opens and closes the panel. Off: nothing.
2. SCP on Delete, movie button, magnifier, AEL/AFL (not wired in the emulator), and L-Fn on a lens that has it: opens, closes, ten times quickly.
3. Screenshot on Delete: live view, a menu, the open panel. Then playback: Delete still erases. Also right after a picture, while it is shown.
4. Movie mode: SCP on another button; Delete and SCP on Screenshot do their normal job.
