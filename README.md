# Caduceus for the Olympus OM-D E-M10 Mark IV

**Film-style looks, built into your camera.**

Caduceus is a free, unofficial firmware mod that replaces the E-M10 IV's Art Filters with film-inspired
looks: warm portrait tones, punchy slide colour, gritty black and white, glowing night scenes. You see the
look on the screen as you compose, and your JPEG comes out of the camera finished. No editing, no presets,
no phone app.

<p align="center">
  <img src="docs/images/v0.3.0/01-picture-mode-looks.png" width="400" alt="Camera menu listing film looks by name: Portra 400, Portra 160, Ektar 100">
  <img src="docs/images/v0.3.0/02-art-submenu-split-tone.png" width="400" alt="Camera menu with Grain, Halation and colour tint settings for one look">
</p>
<p align="center"><sub>The camera's own menus, captured in an emulator from version 0.3. Look names and rows differ slightly in newer versions.</sub></p>

> [!WARNING]
> **You are modifying your camera's firmware, at your own risk.** A failed or wrong update can leave the
> camera unusable, and you should assume it voids your warranty. It is for the **OM-D E-M10 Mark IV with
> firmware 1.1 only**. Never install it on any other camera.

## Why?

The E-M10 IV is a small, lovely camera to carry around, but its Art Filters are bold effects that are hard
to use every day. Caduceus turns those same slots into looks you might actually leave switched on, and lets
you make your own.

## What you get

- **31 ready-made looks** in the Art Filter menu, under their own names: Portra 400, Ektar 100, Velvia 50,
  Kodachrome 64, CineStill 800T, Tri-X 400, HP5 Plus, Teal & Orange, Cyanotype and more.
- **Fine-tuning on the camera:** film grain, halation (the red glow around bright lights), soft bloom,
  clarity, sharpness, and separate colour tints for shadows and highlights — all in the ART quick-menu
  sidebar with live value icons, and with quick Glow, Border, Grain and Halation tiles right in the
  Super Control Panel.
- **Full look or colour only:** the Art menu gives you the whole film look, with grain and glow. Color
  Creator gives you just the look's colours, with quick dials to adjust them (`Color: <name>` in the
  Picture Mode menu, `C:<name>` in the Super Control Panel).
- **Look names in EXIF:** saves the active look's name to EXIF (`ImageDescription` and `UserComment`) on
  both JPEG and RAW (ORF) files.
- **Your own looks:** design them in your web browser with the
  [Caduceus Control Panel](https://cakelesscoder.github.io/caduceus-ep7/), copy one file to the SD card, done.
  Looks can be shared as short text codes.
- **Softer, less "digital" JPEGs:** in-camera sharpening is off by default for photos taken with a look.
- **Lowest shutter speed for Auto ISO:** stop P and A modes from dropping to a blurry shutter speed.
- **A truer screen:** corrects a slight magenta cast on the rear display.
- **Photo borders:** add a white or black frame to your JPEGs, in five widths. Off until you choose one.
- **Smooth video with looks:** film looks work in 4K and Full HD at the full frame rate. Video gets the look's
  colours; grain, halation and glow are for photos only.
- **Upright vertical videos:** clips filmed with the camera on its side play the right way up on computers and phones.
- **XPan (65:24) and 21:9 photo formats:** ultra-wide aspect ratios with matching live view, tap-to-focus,
  and Super Control Panel / live-view icons.
- **Flat "log" video:** Movie mode with Picture Mode *Muted* records a flat log curve for colour grading
  (stills in Muted stay stock).
- **Extra options you can switch on:** 4K at 150 Mbit/s (needs a V30 card) and IR swap (infrared-converted
  cameras only).
- **New in 0.9:** [High Res Shot and Live ND Shooting](#new-in-09). On a tripod, one press gives an 80 megapixel raw file, or averages
  2, 4 or 8 pictures into one so that water blurs as with an ND filter.
- **From 0.8:** [Pro Capture and new menu pages](#new-in-08). Two more drive modes keep the moments before you press the shutter, using the
  camera's own code. A new menu page **A2** adds settings such as drive mode speeds, Preset MF and release priority.
- **From 0.6.0:** [a small focus point and two button functions](#new-in-060). **Small** is an AF area about half the size
  of *Single*. **Lens Corr.** switches the lens distortion and colour-fringe corrections off and on. **Screenshot** saves what
  is on the screen as a PNG file.
- **RAW files stay untouched.** Shoot RAW+JPEG and you always have the original.
- **You can go back.** Every build includes a file that restores the official firmware.

The looks are inspired by film stocks and tuned by hand. They are not exact scientific recreations.

## Install

Allow about 15 minutes. You will type a few commands, but no programming is needed.

Caduceus cannot hand you a ready-made firmware file, because the camera's firmware belongs to OM Digital
Solutions. Instead, your computer downloads the official file from OM and adds the mod to it.

**You need:** an E-M10 IV on firmware **1.1** (check *Setup → Firmware*), a fully charged battery, an SD card
formatted in the camera, and a Mac or Linux computer, or Windows with [Git Bash](https://git-scm.com/downloads),
with [Python 3.9 or newer](https://www.python.org/downloads/) (the `python3` that comes with macOS is fine).

### 1. Download Caduceus

On this page, choose **Code → Download ZIP** and unzip it. Open a terminal (on Windows, Git Bash) in the
unzipped folder.

### 2. Download the official firmware

This asks OM's update server for the E-M10 IV file and saves it where Caduceus expects it (about 111 MB):

```bash
mkdir -p firmware/stock && cd firmware/stock
curl -fsS -A Olympus -H 'Content-Type: text/xml' --data-binary '<?xml version="1.0"?><firmware_demand><revision>0001</revision><mac_address>00-00-00-00-80-D6</mac_address><time>20260101000000</time><language>ENU</language><application>FWUT</application><type>0000</type><version>00005000</version><os>WIN</os><country_code>0001</country_code><hardwares><firmup_mode>0</firmup_mode><hardware_info><hard_code>OLYE140000000000</hard_code><firmware_version>00001000</firmware_version><serial_no>V5PF30000</serial_no><default_languages><code>ENU</code></default_languages></hardware_info></hardwares></firmware_demand>' https://fw01.om-digitalsolutions.net/ww_inform/fcache.do | tr -d '\r\n' | sed -n 's:.*<url>\([^<]*\)</url>.*:\1:p' | sed 's/&amp;/\&/g' | xargs curl -f --progress-bar -O
cd ../..
```

The server only offers the newest firmware. If OM releases something after 1.1, the next step will refuse
the file rather than build something untested.

### 3. Build your update

```bash
python3 port/scripts/build_em10iv.py --from-edits port/releases/v0.9.0/edits.json --dist dist/v0.9.0
```

This needs only Python 3.9 or newer: no venv, pip, `numpy` or internet (`numpy` is used if installed, for speed).
On Windows, use `python` instead of `python3`.

Your files are now in `dist/v0.9.0/`.

Prefer not to type commands? Double-click **`Build Caduceus (Mac).command`** (on Windows, **`Build Caduceus (Windows).bat`**)
instead. It builds the same files into a folder called `SD card files`, and asks about the options below.

**Options:** these are on unless you turn them off: Color Creator looks, upright vertical videos, photo borders,
XPan and 21:9, log video and the crash logger. 4K at 150 Mbit/s (needs a V30 card) is off unless you turn it on. IR swap (infrared-converted cameras only) is a button
function that starts off. The commands above build the standard set; the double-click
installer asks. Every feature, and how to turn it on or off: [Features and options](docs/INSTALL.md#features-and-options).

### 4. Put it on the camera

1. Copy the **`DCOLYMP`** and **`EM10MOD`** folders from `dist/v0.9.0/` (or `SD card files`) to the top level of your SD card.
2. Make a second, clearly labelled **rescue card**: put `restore/E1409999.BIN` in a folder called
   `DCOLYMP` on it.
3. With a **full battery** and the camera off, insert the first card.
4. **Hold OK while switching the camera on**, until the status light comes on.
5. **Wait while the light is solid.** Do not switch off, open the battery door or remove the card.
6. When the light **blinks steadily**, it is finished. Switch off and on again.
7. *Setup → Firmware* should read **Caduceus 0.9.0**.
8. Delete the `DCOLYMP` folder from your shooting card. **Keep `EM10MOD`**, it holds your looks.

The [full install guide](docs/INSTALL.md) covers checks and what to do if something goes wrong.

## Using it

Every look can be used in two ways. Both use the same looks, in the same order.

| | **Art menu: the full film look** | **Color Creator: colour only** |
|---|---|---|
| Colours, contrast, shadow/highlight tints | ✅ | ✅ |
| Grain, halation, glow, clarity | ✅ | — |
| Sharpening | off by default | the camera's normal Sharpness setting |
| Photo borders | ✅ | — |
| Quick adjustments | grain, halation, glow, sharpness, tints, border | Vividness, Highlight, Shadow |

Use the Art menu when you want the finished film photo. Use Color Creator when you only want the look's
colours, for a cleaner JPEG.

**Art menu (full film look)**
- **Pick a look:** turn the mode dial to **ART**, or choose one under **Picture Mode**.
- **Adjust it:** use the **ART quick-menu sidebar** (every row shows its live value icon), open *Picture Mode →
  Art Filter → right*, or use the four Film Sim tiles (**Glow**, **Border**, **Grain**, **Halation**) right in
  the **Super Control Panel** (LV-SCP in P/A/S/M) with the sub-dial or OK. Leave a setting on **Look** to use
  what the look was designed with.
- **Add a border:** choose **Border** in the ART sidebar, Picture Mode submenu, or Super Control Panel: White +1
  to +5 or Black -1 to -5, where 5 is the widest. It applies to every look and is added to the JPEG only.

**Color Creator (colour only)**
- **Pick a look:** choose **Picture Mode → Color Creator** (`Color: <name>` in the Picture Mode list) and turn
  the **Hue** wheel. Each step is the next look, in the same order as the Art menu. The Super Control Panel
  shows `C:<name>`.
- **Adjust it:** **Vividness** makes the colours stronger or softer. **Highlight** and **Shadow** brighten or
  darken those tones. At 0 you get the look as designed.
- Turning Hue past your last look gives you the camera's standard Color Creator.

**Both**
- **EXIF tags:** every still taken with an active look records the look's name in `ImageDescription` and
  `Caduceus <name>` in `UserComment` on both JPEG and ORF files.
- **Change the looks:** make your own in the
  [Control Panel](https://cakelesscoder.github.io/caduceus-ep7/), export for the **E-P7** (the same file works
  here), save it as `EM10MOD/LOOKS.BIN` on the card and restart the camera. More in the
  [looks guide](docs/LOOKS.md).

## New in 0.9

Both are in **Shooting Menu 1**. Only one can be on at a time. Use a tripod. The pictures are RAW only.

**High Res Shot**
- Choose **On**. The camera takes 8 pictures, moves its sensor a tiny bit between them, and makes one 80 megapixel raw file. Its name starts with `H`; the normal
  20 megapixel file is saved too.
- **Shutter Delay** lets the camera settle after you press: 2 seconds unless you change it. If the picture has jagged edges, use 4 seconds.
- **Charge Time** is a pause between the pictures, so a flash can recharge.

**Live ND Shooting** (only in S and M)
- Choose **On** and an **ND Number**: ND2, ND4 or ND8. The camera averages 2, 4 or 8 pictures into one 20 megapixel raw file whose name starts with `N`.
  Moving water or people blur, and the picture has less noise. The brightness stays as you set it. There is no preview of the effect.

While one of them is on, the drive mode is *Silent Single* or *Silent Custom Timer*. Your own drive mode and picture quality come back when you switch it off.
Wait until the card light is off after each shot.

**Buttons:** **SCP** (Super Control Panel) is a new choice in *Button Function*, and **Screenshot** can be set on the Delete and SCP buttons too.

**Fixed:** in 0.8.0 the camera can stop when the AF area is *All* and you press Right on the AF target screen.

**Tested on a real E-M10 IV:** High Res Shot, ND8 and the menus. ND2 and ND4 have only run in the emulator
([test checklist](port/docs/v0.9.0_checklist.md), [details](port/docs/high_res.md)).

## New in 0.8

**Pro Capture** saves pictures from just before you press the shutter. The firmware already had the code for it, but no way to switch it on.
- Choose it in the drive mode list: **Pro CapH** (up to 11 pictures a second) comes after *H Silent*, **Pro CapL** (5 a second) after *L Silent*.
- **Half-press and hold.** Two green arrows show while the camera keeps pictures. Let go, and nothing is saved.
- **Press fully** to save the last pictures from before the press (set to 6) and new ones for as long as you hold the button.

This replaces the **Pre-Capture** button function of 0.7. If a button was set to it, give that button another function.

**Custom Menu A is now A1, and there is a page A2**

| Where | Setting | What it does |
|---|---|---|
| A2 | Drive Mode Customization | Speed and picture limit of the sequential and Pro Capture modes, and the number of pictures from before the press |
| A2 | Preset MF distance | The distance for the new AF mode **PreMF**: the lens goes there by itself. Also a button function |
| A2 | Release Priority | Whether the camera may take the picture before it has focused, for S-AF and C-AF |
| A2 | AF Scanner, C-AF Lock, MF Clutch, AF Area Pointer | Focus settings the camera had but did not show |
| A1 | AF Limiter | Limits autofocus to a range of distances |
| D2 | Bulb/Time Focusing | Focus by hand during long exposures |

*Lens Info Settings* moved from page A to page I.

In the AF mode list, press **INFO** on PreMF to take the distance from what you focus on.

**Tested on a real E-M10 IV:** both Pro Capture modes (High about 11, Low about 5 pictures a second) and PreMF. The other new settings can be changed in
the emulator, but what they do on the camera has not been checked one by one ([test checklist](port/docs/v0.8.0_checklist.md)).

## New in 0.6.0

Version 0.6.0 is based on the original project's test version 0.5.2-rc2. It worked on a real E-M10 IV; its parts were not reported one by one.
Besides the three functions below it brings, among others, *Next Look*, *Prev Look*, *Border* and *Log* as button functions, functions for
the Delete and SCP buttons, and recording video with the shutter button ([release notes](docs/RELEASE_NOTES.md)).

**Small focus point**
- Press an arrow button to open the AF target screen, press **INFO**, then up or down to `[·]s`, and OK.
- One focus point with about half the focus area of *Single*. The screen shows a small box, and a square for every point you can choose.
- Not checked one by one: dim light, continuous AF, video and different lenses.

For the two button functions, open **Custom Menu B → Button Function**, pick a button, and choose the function near the end of the
list, before *Off*.

**Lens Corr.** (AEL/AFL, magnifier, movie, Delete, SCP or arrow buttons, or the lens's L-Fn button)
- Each press in live view turns the corrections for distortion and colour fringes off or on, for every lens. Live view
  shows the difference in distortion; photos leave out both corrections.
- While they are off, the screen shows **LENS CORR OFF**. They are always on again after switching the camera on.

**Screenshot** (AEL/AFL, magnifier or movie button, or the lens's L-Fn button)
- Each press saves the screen as `SHOT0000.PNG`, `SHOT0001.PNG` and so on, in the top folder of the card. It works in menus and
  live view.
- **SAVING** shows until the file is finished. Do not switch off or take the card out before it is gone.
- While the movie button is set to Screenshot, it does not start a video in photo mode.
- The viewfinder, playback, ART modes, focus peaking and Live Composite have not been checked one by one.

More: [small focus point](port/docs/small_target_af.md), [Lens Corr.](port/docs/lens_correction.md),
[Screenshot](port/docs/screenshot.md), [test checklist](port/docs/v0.6.0_checklist.md).

## Going back to normal

Insert the rescue card and repeat the hold-**OK** update. *Setup → Firmware* returns to **1.1**.

## Good to know

- **Tested on a real camera:** version 0.5 passed its camera tests on an E-M10 IV
  ([test log](port/docs/test_logs/phase4_hardware.md)). Versions 0.5.1 and 0.6.0 passed shorter tests, 0.8.0 was tested for Pro Capture and PreMF, 0.9.0 for High Res Shot, ND8 and its menus, and some of their new
  options have only run in the emulator ([release notes](docs/RELEASE_NOTES.md)). Restoring the official firmware was tested earlier in
  the project. It is a hobby project, so expect rough edges.
- **One freeze has been seen**, after several quick shots with a Bloom look. It has not happened again.
  Removing the battery recovered the camera.
- **If the camera ever crashes,** start it again with the card in and wait 10 seconds. It may then save a file
  called `EM10MOD/CRASH.BIN`, which helps find the cause. Please attach it when you report the problem.
- **4K at 150 Mbit/s can stutter when played in the camera.** The files play normally on a computer.
- **Color Creator has no grain or glow, by design.** It is the colour-only way to use a look. Pick the same
  look in the Art menu for the full effect.
- **It cannot add hardware features** such as phase-detect autofocus, subject tracking or charging while in use.

Found a problem? See [troubleshooting](docs/TROUBLESHOOTING.md) or
[open an issue](https://github.com/hessius/Caduceus-EM10IV/issues). Please never attach firmware files.

## Credits

Based on Caduceus for the Olympus PEN E-P7 by **cakelesscoder**
([github.com/cakelesscoder/caduceus-ep7](https://github.com/cakelesscoder/caduceus-ep7)), with research and
tooling from `flatpanda/om-emu`, `emudojo/caduceus`, `androidfanman/caduceus-om3` and `tadejs/caduceus-om5`.
See [NOTICE](NOTICE).

Released under the [Apache License 2.0](LICENSE), without warranty. Not affiliated with OM Digital Solutions,
Olympus, Kodak, Fujifilm or CineStill. Product and film names are trademarks of their owners.

---

**Developers and tinkerers:** [development notes](docs/DEVELOPMENT.md) · [release notes](docs/RELEASE_NOTES.md)
· [camera test log](port/docs/test_logs/phase4_hardware.md) · [roadmap](https://github.com/hessius/Caduceus-EM10IV/issues/35)
