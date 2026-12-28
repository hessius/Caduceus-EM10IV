# Screenshot button (`feature_screenshot`, `--screenshot`)

Status: works on an E-M10 IV (`camera-tested` 2026-12-23 in a local test build, confirmed by the user: menu, live view, a photo and a burst
afterwards; 2026-12-24/25 in v0.5.2-rc2-buttons2 and -buttons3: faster, live view copied first, SAVING at once). Viewfinder, playback, ART modes,
focus peaking and Live Composite were not reported one by one. In v0.6.0 (`camera-tested` as a
whole, 2026-12-25; its black edge in live view was not reported separately).
The first version failed, see "First camera test". The same feature runs on the E-M10 II, where one playback screenshot was
confirmed on a camera; every address below was found and checked again on E140.

## Use

Custom Menu B > Button Function > AEL/AFL, magnifier, movie button (or L-Fn on lenses that have it) > **Screenshot** (last choice before Off).
Each press saves what the screen shows as `SHOT0000.PNG`, `SHOT0001.PNG`, ... in the top folder of the card. A number that is there already is
never overwritten. 720 x 480 from the monitor, 1024 x 768 from the viewfinder.

- Works in live view, menus and playback. A button set to Screenshot does nothing else, on any screen. No sound. **SAVING** stands near the top until the file is closed; it is not in the file.
- The movie button no longer starts a movie while it is set to Screenshot. In movie mode the buttons keep their normal job.
- The arrow buttons cannot be chosen: the menus need them.
- Nothing is saved without a card, on a display of another size (HDMI), while the last one is still being written, or once a USB cable was
  seen, until the camera was off and on again: the camera's idea of the card can be out of date after a computer changed it.
- Wait until SAVING is gone before switching off or taking the card out.
- Focus frames and face frames may be missing if the camera draws them on a layer of their own that is not read (`analysis/guess`).

## How it works

| Step | Where |
|---|---|
| Menu | function 3265: a stock name in every menu and help table, but no action (dispatch table `0x60f25a24`) and in no list of allowed values. New texts at `0x6119d44c`, `0x611aa084`, `0x611b8780`, `0x611b8a50`; added to the lists of settings 47, 49, 48 and 56 |
| Key events | `0x602d70b4` (Sec 2, `call 0x6030b210,[d2],8`, the key filter; gated): the event of a Screenshot button is answered with 0, "for nobody" |
| Buttons | event `0x0200kkkk` press, `0x0201kkkk` release. `0x1208` AEL/AFL = setting 47, `0x1209` magnifier = 49, `0x120a` movie button = 48 (prop `0xecc2`), `0x2202` L-Fn = 56 (prop `0xece2`). All four seen in om-emu |
| Work | own task `CADSHOT`, priority 55, made at the first press; two 16 KB blocks from the camera's memory pool, never given back |
| Copy | the first thing after the sign: any free block of picture pool 0 (20 from `0xb0000000`), else one of the three small playback blocks of pool `0xf00` (`0xa4ea06c0`), given back at once when a key is pressed. Borrowed and given back with the camera's own calls, and only if every other pool that lies over it is idle. If one gets busy before the file is finished, it is given up and removed |
| Sign | SAVING, drawn into the uppermost menu layer where that is all one color, so it can be taken out of the copy and off the display exactly |
| Left edge of live view | on the monitor the window of the live picture (640 wide) starts 8 columns before the picture. Those columns are old memory (seen in `camera-tested` files: pink, green, gray); the camera's own screen does not show them, so they are written black. Only for a YCbCr picture 1, 640 wide on the 720 display, address ending in `0x40`, not in playback |
| No copy | in playback, movie mode, or when the memory is in use: straight from the display's memory |
| File | PNG without compression. With the borrowed block the whole file is made in memory first (16 MB into the block, behind the copied layers); only then is it opened on the card, written in 16 KB pieces and closed. Without the block, or with a small one, it goes to the card 5 to 7 lines at a time. A comment in it holds the display's registers, to find out about a wrong picture, the result of the press before if the block was borrowed, and what was in the way if not |

Which layers are shown comes from the display unit (`0x9c000000`, latched copies at `+0x400`): three picture layers (YCbCr 4:2:2, or 32 bits with
transparency), three menu layers (palettes at `0x60ed2ee8`), windows, scaling. Order from the bottom: picture 1, 2, 3, menu 2, 3, 1.

Memory from `0xc4000000` on is not in the CPU's own view. It is read through the stock window (`0x60066719`, put back with `0x600668d1`), interrupts off, 8 KB at a time.

- Code and data: Sec 6 extension `0x61228400..0x61228c00`, `0x61228d40..0x61229000`, `0x61229ec0..0x6122a000`, `0x61224d80..0x61224f00` (end of the sidebar icon data's budget), the rest in the Section 1 extension (`reloc1`, code and constants only), or in the Sec 6 relocation window when a build has no `feature_sec1_ext`. Layout v2 only.
- State: `0x61229e10` (176 B) in the Sec 6 extension (stores there are `camera-tested`); the on-camera self-test does not check those bytes, because they change. v0.5.2-rc2 kept it in RAM at `0xa2aea600`.
- Last result: 0 written; 1, 3, 14 card write failed; 2 card, USB or memory changed in the middle; 10 no card; 11 no free number; 12 unknown display; 13 file not opened.
- With `feature_btn_fn` (0.5.2) that module writes the lists and picker tables of AEL/AFL, magnifier and movie button, with Screenshot in them. Delete and SCP have
  it too, but only in live view and menus, so Delete keeps deleting in playback (`emulator-only`, [scp_button.md](scp_button.md)).
- With `feature_lens_corr` that module writes the value lists for both (`value_lists` in its `patch.py`); a build without this module is byte-identical to before.
- `shot.gen.s` is the compiled `shot.c`: run `regen.sh` after a change. The builder needs only the assembler.

## First camera test (first test build, 2026-12-23, reported by the user)

Two presses, one on the button page of the menu and one in live view: `SHOT0000.PNG` all black, `SHOT0001.PNG` 0 bytes.

- **Black** (`camera-tested` cause: read from the comment in the file). The latched layer addresses come without the top bit on the camera: picture 1
  `5f817000`, picture 2 `5f02e000` (switched on, 720 x 480), menu layers `2ff7cc00`, `2fe76400`, `2fd6fc00`. The memory is at the value
  with `0x80000000` added. The first version took them for "not memory" and left every layer out. om-emu gives the full address, so its tests passed.
- **0 bytes** (`analysis/guess`). The file was opened and never closed: most likely the camera was switched off or the card taken out before the end.
  A task that got stuck is not ruled out. The file is now opened only when it is finished in memory, so that this is much less likely.
- What follows from the addresses: live view is above `0xc4000000` (`0xdf02e000`), so it is read through the window. That works on the camera since
  the second test build (live view screenshot confirmed by the user).

## Checked in om-emu

`node port/scripts/emu_harness/verify_screenshot_emu.mjs` (about a minute): chosen by key presses; files against the emulator's screen for live view, menus and
playback on both displays; colors, scaling and transparency of made-up picture layers; the black edge of live view, and pictures that must keep theirs; the sign; the window; numbering; all four buttons; the refused cases;
addresses in the form the camera gives; no file on the card before the picture is finished; next to Lens Corr.; the task's stack; every stock routine called as stock code calls it.

Stood in for there: the picture memory (the emulator has 256 MB, the block is above it), live view, the window. Only a camera can show these: see the status at the top for what was confirmed.

## Not yet reported one by one on a camera (menu, live view, a photo and a burst afterwards are confirmed)

1. Menu and playback first, then live view on the monitor and in the viewfinder: is the picture there, with the right colors?
2. Whether live view stutters.
3. Take a photo right after a screenshot, a burst, and a screenshot right after a burst: photos must be undamaged.
4. Live view in ART modes, e-Portrait, Live Composite and with focus peaking: these may use the picture memory in a way the pools do not show.
5. The refused cases: no card, USB cable, HDMI, movie mode.

## Sources

Method and rules for the borrowed block: fenykl (`sdk/lib/shot.c`), MIT License, Copyright (c) 2026 Josef Gajdusek (`LICENSE.fenykl`), by way of Caduceus for the
E-M10 II. The button function and the second picture layer in its own window: Olympus-EM5ii-Firmware (yogihybo), Apache License 2.0. No address was taken over.
