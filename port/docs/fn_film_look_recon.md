# Next Film Look on Fn (E140 v1.1)

Scope is one assignable stills action for [#159](https://github.com/hessius/Caduceus-EM10IV/issues/159) and [#41](https://github.com/hessius/Caduceus-EM10IV/issues/41). Baseline is Caduceus v0.5.1, commit `4ace620`. No firmware edits or camera tests in this investigation.

## Picture mode and variation

- **Emulator-only.** Tracing the stock Shooting Menu 1 Picture Mode picker showed that choosing Pop Art II writes picture mode SID 111 with internal value 100 and variation SID 363 with value 2. Pop Art I shares SID 111's internal value but writes variation 1. At the property layer these are `0x9481[0]` and `0x44c1[1]`. The session's displayed SID 111 is 8 for both.
- **Emulator-only.** Called the stock `0x602c0aaa` settings helper from a live view session with `d0 = SID`, `d1 = internal value`, frame `[0xc0, 12]`. `(111,100), (363,2), (111,101), (111,100), (363,1)` produced the expected raw property readbacks, including retaining Pop Art II while in Soft Focus and clearing it with the final variation write. This proves the settings transition. Live-view redraw and capture look application through this helper need separate tests.
- **Analysis/guess.** Disassembly and the menu trace show `0x602c0aaa` writing the stored user value through `0x602dae94`, then the active setting through `0x602da9cf`. The menu invokes it inside a larger settings transaction; the shortcut should use the highest stock transaction that can run in the shooting UI context and issue the same refresh as the picker. A direct property store skips the user value and is a poor starting point.
- **Analysis/guess.** Reuse the core's ART slot map and the same populated-slot predicate as ART UX (loaded pack, index in bounds, nonempty name). Derive the current slot from picture mode and variation. Start at the first assigned slot when outside the mapped looks, skip empty slots, wrap, and leave settings alone for a missing pack. Confirm the stock mode and variation validity rules before including a slot. Keep the first prototype in idle stills live view.

## Button dispatch and assignment

- **Analysis/guess.** On E140, the shooting function dispatcher starts at `0x60cdbfee`. By `0x60cdc029`, `d2` holds the action ID and the stock execution check at `0x60ccac45` has passed. The dispatcher accepts IDs 1–89 and dispatches through the table at `0x60f34ed0`. The execution check looks up per-action metadata via `0x60ccadf3`; extending the jump table alone leaves a new ID without that metadata. `0x60cdc029` is a candidate observation point, not a finalized hook.
- **Emulator-only.** A stock REC press reached that dispatcher with action ID 26. The tested emulator session had no `fn` control or accepted `fw_1208` alias. `shortcut` was accepted but did not hit this dispatcher in the test. The physical E140 Fn input, its assignment SID, and its press versus release behavior still need to be resolved.
- **Analysis/guess.** `cc_label_sites.md` locates stock Button Function label tables, including the right-side value labels at `0x61196b78`. Its SID 653 picker concerns Multi-Function. SID 653's validator is a signed range, so the label reference does not establish that SID as the main Fn assignment. Trace the actual picker write and option-list reader before choosing an action ID.

## Next probe

1. Trace a stock Fn reassignment from the menu to identify the assignment SID, allowed values, and publisher. Trace press, hold, and release into the shooting action path and distinguish Fn from REC and playback.
2. Prototype only one action after verifying the stock transaction for committing the filter and variation together. Assert the active look resolves correctly and live view and the next still capture use it. Cover a same-filter variation jump, a cross-filter jump, an empty slot, wraparound, and a missing pack.
3. Test that the stock Fn choices remain selectable and that one press causes one change. Persistence and physical Fn behavior require a camera check.

Useful static probes:

```sh
python3 port/scripts/fw.py batch 'sid 111 363 653' 'dis 0x60cdbfee +0x64' 'dis 0x602c0aaa +0x18' 'read 0x60f34ed0 40 --as u32'
```

## Revised action: open Film Looks

- **Analysis/guess.** The existing stills Super Control Panel Picture Mode tile (cursor 14) opens the native bottom-strip picker. Its OK handler at `0x60e4ae76` takes the selected SID from the active SCP viewer and stores it at `0x61fc395c`. The following state enters at `0x60e4d301`, looks up group 18/state 111 through `0x60e413de`, saves the viewer at `0x61fc3920`, and sends event `0x9749`. State 111 uses viewer `0x3f`, label `0x1a`, which already uses the Caduceus label resolution path. See [SCP picker dispatch](scp_art_tiles.md#25-ok-press-sub-dial--picker-dispatch-and-canexec_get-audit) and [label sites](cc_label_sites.md).
- **Analysis/guess.** The viewer constructor is embedded in the GUI state lifecycle. Jumping directly into it from the shooting button handler could leave selection events and return navigation attached to the wrong parent. Trace a stock direct-view action and use its UI request or state transition as the model. First prove the existing Picture Mode picker opens from idle live view and returns on OK/Menu. A picker showing only loaded ART looks still needs filtering or an ART-only stock entry point.
- **Emulator-only.** On v0.5.1 with the starter pack, I enabled LV-SCP for P/A/S/M using the existing harness's menu sequence. On the Picture Mode tile, OK hit `0x60e4d303` with group 18/state 111, initialized the `0x3f` viewer, and entered `SS_MENU_LV/ID_ST_MENU_FUNC_DIRECT`. Right eight times and OK changed SID 111 from 8 to 13 and returned to shooting live view. The default Live Control entry instead stayed at `ID_ST_ANIMATION` in this emulator run. Direct entry from Fn and cancel were not exercised.

## Existing actions for the stock buttons (#41)

`feature_button_options` is a separate data-only development module. E140's three exposed assignment validators (SIDs 47, 48 and 49) each start with 12 entries. They now share the 28 existing options from SID 571 plus the dedicated Record setting (426). The module reuses only the three old lists' storage and edits only their validators. The stock literal cross-references for those lists are their three validator pointers. The donor stays in place. This follows the E140-specific layout in om-betterware's archived button unlock, with explicit stock-record checks in the Caduceus builder.

```sh
python3 port/scripts/build_em10iv.py --module feature_button_options --emit-edits tmp/button-options.json
```

The development recipe has four edits, with no overlapping spans in the v0.5.1 release recipe. The emulator's native validator lookup returned 29 entries for SIDs 47/48/49 and the original 28 for SID 571. Reassigning REC (SID 48) to stock option 3340 reached existing shooting action ID 11 on a REC input. Visible picker coverage, behavior of the other added assignments, and physical camera tests are pending.

**Camera-tested (2026-12-25, user report).** The v0.5.1 button-options test build with upstream Panasonic aperture-ring support worked on the user's E-M10 IV. The report did not identify individual button/action pairs or cover all 29 options. See [the exact test recipe](../releases/v0.5.1-test-button-options/edits.json).

## Direct entry probes from shooting live view

**Emulator-only.** Used the v0.5.1 button-options recipe with the Panasonic ring enabled. Starting at `SS_COMMON/ID_ST_CA_REQ_DISP`, tested the native GUI requests directly with OM-Emu's `EV:<index>:<data>` input. These probes inject GUI requests and do not exercise an assignable button.

| Request | E140 GUI message | Result |
|---|---|---|
| `EV:161:4` | `0x9715`, Start Live Control | Opened the generic live-control state on this body, not the direct Picture Mode state documented for E143. OK entered `ID_ST_ANIMATION`; Picture Mode stayed at Natural. |
| `EV:163:0` | `0x9718`, Start ART Select | Entered `ID_ST_ART_SELECT_MODE_START` and changed Picture Mode from Natural (1) to Pop Art (8) before confirmation. Right and OK did not complete selection in this session. |
| `EV:163:111` | `0x9718`, Start ART Select | Entered the ART startup state with Natural still selected, then moved to `ID_ST_ANIMATION` on Right. |

Static E140 references: the request-index table starts its relevant rows at `0x611261d8`, and `0x611c981d` names `EVT_START_ART_SELECT`.

**Next implementation boundary.** Reuse the confirmed SCP Picture Mode editor through its parent state. Capture the native requests and return sequence of a stock direct-view button action as a model. A prototype must enter the editor without changing the current setting, apply a selection through OK, and exercise cancellation from Natural and an existing ART look before assigning a new firmware action ID. Opening the ART startup state changes the look before confirmation with a zero payload, so it is unsuitable as-is.

## Picture Mode button development candidate

**Emulator-only.** The optional `feature_button_picture_mode` module adds a localized **Picture Mode** choice to the three stock Button Function lists. Action 82 returns GUI request 217 and next shooting-application state `0x5704` through the same result packet used by the native WB shortcut. A private payload selects the stock Picture Mode viewer. The action is disabled in Movie mode.

The earlier GUI-only route left the shooting application out of sync. A second press failed even after reassigning REC to its stock action. The native route enters the direct editor immediately and closes through the stock OK reply. MENU restores the starting picture mode and its active ART variation before sending that same reply. The stock viewer applies previews while scrolling and can update stored variations for other filters.

The targeted emulator harness assigns REC through Button Function and checks three consecutive opens, confirmation of a preview, cancellation back to Pop Art II, and confirmation without changes.

```sh
python3 port/scripts/build_em10iv.py --module feature_sec6_ext feature_sd_loader feature_button_options feature_button_picture_mode --emit-edits tmp/button-picture-mode-module.json
node port/scripts/emu_harness/verify_button_picture_mode_emu.mjs port/releases/v0.5.1-test-picture-mode-button/edits.json
```

**Camera test pending.** Exercise the physical Fn and REC buttons in a stills mode. Confirm that scrolling previews a look, OK retains it, and MENU restores it and returns to shooting. Reopen the picker after each exit and confirm the shutter still works.

The build matrix was deterministic across two builds. Its binary audit passed all 51 targets. The exact release recipe also passed the stock-byte, section-tail and overlap checks, and the REC harness passed both with and without the starter LOOKS.BIN. Packaging remains pending because the upstream installer variant build and max-stack Border emulator check exceeded their timeouts on this machine. Neither test contains the Picture Mode module.

**Camera-tested (user report, 2026-12-28).** With the original Picture Mode test recipe, AEL opened the picker, OK applied the selection, MENU cancelled, and the assignment survived reboot.

**Emulator-only.** The [toggle test recipe](../releases/v0.5.1-test-picture-mode-toggle/edits.json) redirects the press of an assigned Fn, Fn2, or REC shortcut to the native MENU event while the shortcut's picker is open. The REC input test verifies cancellation restores Pop Art II. Synthetic Fn and Fn2 GUI events verify that only assigned presses cancel and that key releases leave the picker open. Repeated physical AEL presses still need a camera test.

## Left-side Shortcut button

**Emulator-only.** E140 control `shortcut` (UI_IN key `0x1224`) produces application press/release events `0x0100008a` and `0x0100008b`. Event-map rows at `0x60f261ac` resolve them to button descriptor 21. The descriptor at `0x60f25924` supplies fixed value 3560 for both edges. From startup live view, a physical-input emulation of Shortcut sent GUI request 183 with payload 3 and opened `SS_MENU_LV/ID_ST_MENU_DTL_SCP`.

Two recipe probes distinguish the work needed on each side. Extending the REC validator and storing 3560 gave the expected setting and action lookup but REC still entered the recording state. Substituting SID 48 in the physical Shortcut descriptor resolved the stored Picture Mode option (0x4344) on both edges but still sent the stock Shortcut request. The stock dispatch has an additional route keyed on the physical event, so neither table edit alone provides remapping.

The implementation needs the stock mode-dependent route behind a callable button action, and the physical Shortcut press routed through the normal configurable action dispatcher when an override is set. A fourth Button Function entry needs its own persistent assignment and should default to the native behavior. Probe the active-mode request and application return state before reusing either, and account for Shortcut in Picture Mode's press-again cancellation.

**Emulator-only.** `node port/scripts/emu_harness/verify_mode_shortcut_emu.mjs port/releases/v0.5.1-test-picture-mode-toggle/edits.json` verifies the native press, its application packet, and the path back to live view. The request comes from the mode-dispatch handler at `0x60cec66f`. The default view uses the branch at `0x60cec933` with next shooting state `0x5704` and request 183, payload 3.

An emulator-only REC prototype temporarily redirected the Picture Mode dispatch slot to a wrapper around `0x60cec66f`. At the action dispatch site, `a2` supplies the shooting context and `a3` the result packet. Passing them in `a0` and `a1` and entering the native handler via `calls` opened the same stock mode menu from REC. Using a `call` with an explicit register frame instead faulted. The prototype borrows the Picture Mode assignment to exercise the route. The shipping action needs a separate label and option value, and the fourth physical button still needs an independent setting and input routing.

**Emulator-only.** The [remappable Shortcut recipe](../releases/v0.5.1-test-remappable-shortcut/edits.json) adds **Mode Menu** as a separate action and exposes **Shortcut** as the fourth row in Button Function. The fourth row uses the stock dormant Fn6 setting (SID 571). Its picker and the alternate transition use the stock SID 571 state, so committing a selection writes the Shortcut assignment. Existing stock Off in this unused slot is shown as Mode Menu and invokes the native behavior. Choosing Mode Menu restores that behavior after a remap. The Shortcut list omits Off because stock Off is used for the default.

Setting Shortcut to Picture Mode uses the configurable-button dispatch and keeps the press-again cancellation behavior. The targeted checks exercised the default Shortcut, assigning Mode Menu to REC, assigning Picture Mode to Shortcut without changing AEL or REC, reopening after exit, and restoring the original mode after a cancelled preview. The camera test still needs to cover the physical Shortcut, setting persistence across a reboot, and modes other than the emulator's startup stills mode. Held-button and release-dependent actions have not been verified on Shortcut.

**Camera-tested (user report, 2026-12-28).** The remappable Shortcut build worked on the E-M10 IV. The user saw clipped text in Mode Menu's icon slot and the wrong description. The physical Shortcut closed the open mode menu, while a reassigned Fn press left it open.

**Emulator-only.** The [Mode Menu toggle recipe](../releases/v0.5.1-test-mode-menu-toggle/edits.json) gives Mode Menu separate title and help text and leaves its icon slot empty. When the native mode-menu state is active (`0x0403`, tracked at `0x61fb1df0`), an Fn or REC press assigned to Mode Menu is translated into the stock Shortcut close event `0x9734` with payload 2. The press-again test also covers unassigned Fn presses, key releases, and reopening after closing. The physical Fn behavior still needs camera verification.

**Camera-tested (user report, 2026-12-28).** The Mode Menu toggle build worked on the user's E-M10 IV. This confirms the fix reported above on the physical body for their setup.

## Aspect Ratio and Photo Border actions

**Emulator-only.** The [camera-test recipe](../releases/v0.5.1-test-border-aspect-buttons/edits.json) adds two stills actions to Button Function. Aspect Ratio reuses the direct editor for SID 270 and the build's installed aspect list. Photo Border reuses the Group 8 popup for SID 878 and the shared border setting. The action checks for the installed Caduceus Border property mapping before opening the popup.

In the direct Aspect Ratio editor, scrolling writes a preview, so cancellation restores the saved SID 270 value. The Border popup keeps a pending index and writes the selection as it tears down. Cancellation restores the original index in the verified viewer before the stock close reply so the highlighted change is discarded. OK uses the native commit in both pickers. Pressing the assigned button again follows the same route as MENU.

```sh
node port/scripts/emu_harness/verify_button_setting_pickers_emu.mjs port/releases/v0.5.1-test-border-aspect-buttons/edits.json aspect
node port/scripts/emu_harness/verify_button_setting_pickers_emu.mjs port/releases/v0.5.1-test-border-aspect-buttons/edits.json border
```

The exact recipe places the relocated button dispatch and label code at `0x6121ed00` after the compiled ART UX code. The combined firmware audit verifies that those spans do not overlap and that the original stock hook bytes match.

## Integration with upstream Button Function

Build with `--button-pickers` to add Picture Mode, Aspect Ratio, and, with the Border module, Photo Border to the upstream Button Function menu. A second press of the assigned button cancels the picker just like MENU. Upstream supplies the SCP button and its Toggle SCP action, plus the existing Look cycling and Border toggle actions. Select Toggle SCP again if you previously assigned the Mode Menu action from a v0.5.1 test build.

The v0.5.3 layout fits the three pickers with the optional USB charging modules omitted. Enabling the entire v0.5.3 module set together with the pickers exceeds Section 1 capacity.
