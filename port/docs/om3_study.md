# What we can borrow from the OM-3 fork (2026-12-28)

Source: [androidfanman/caduceus-om3](https://github.com/androidfanman/caduceus-om3) at `a6d521da` (v0.42.1 era),
Apache-2.0. Read: its docs, lab notebook and parts of the source. Nothing was built or run.

Two kinds of claim, kept apart:

- **OM-3 result**: what that project reports from its own camera or emulator. It is not evidence for the E-M10 IV.
- **E140**: what is known here. Unless said otherwise, nothing below is verified on E140 (`analysis/guess`).

No OM-3 address applies to E140 (AGENTS.md rule 6). Borrow the method, find our own sites. Code or numbers taken
from the fork need credit in `NOTICE`.

## Film simulation

### Grain

What "custom grain that isn't slow" is, in two steps:

1. **v0.25, no extra time** (OM-3 camera-tested): the camera's own Grainy Film texture is blended into a colour photo
   during development by the image processor (combiner 1).
   Notes: `research/notes/2026-11-08-grainy-film-s-grain-path-in-the-firmware.md`.
2. **v0.40 and later, their own grain** (OM-3 camera-tested): the CPU fills a replacement for the camera's grain tile,
   and the image processor blends it as before. Film Grain 1..5, Grain Size Fine / Medium / Coarse, colour grain,
   round clumps. It is **not free**: about 0.27 s (Medium) to 0.35 s (Coarse) of CPU per photo in their logs. One
   version rebooted the camera after about 30 burst shots; a faster one was reported fine.
   Source: `firmware/src/editor.s` `tg_*`, model `research/grain/tile_model.py`, hooks on the texture builder.

E140 today (`port/patches/feature_grain`): already the hardware route (stock texture `0x8001` + combiner 1), Low /
Med / High, brightness only, one size. It gets there by forcing the Grainy Film II work list. The fork instead
attaches the texture to the colour development request. No timing of our grain on camera was found, so whether ours
costs time is unknown.

To port: find the E140 texture builder and tile loader, confirm the tile format and size (theirs: 1536 x 1536,
4.7 MB as YCbCr), check the second-input gains in our combiner 1 hook, fit the generator (a few KB, estimate).
Cheaper first step: five strengths from our existing gain table (data only).

### Other film features

| Feature | OM-3 | E140 today | Worth it |
|---|---|---|---|
| White balance per look (mode, Kelvin, shift) | released v0.28, camera-tested | not applied by a look; Aerochrome needs WB set by hand | yes, high |
| R / G / B curves per look | released v0.30 | base curve choice and split toning only; no per-channel curves | yes, needs a `LOOKS.BIN` format change |
| ISO per look ("Film ISO") | released v0.41 | none | yes, medium |
| Channel swap row (before the mix) | released v0.41 (the colour itself camera-only) | #153; matrix range in `v0.5.2_mix_range.md` | comment on #153 |
| Halation speed and radius | Grain + Halation photos much faster by v0.42; radius choices | `feature_halation_cpu`, speed not measured | measure first |
| 20 colour-matched films and 40+ more | in their LookLab | our starter pack; Aerochrome ported (PR 179) | convert a few; approximate, their engine differs |
| Black and white with the camera's colour filters | v0.42 | mono looks exist | low |
| Films kept in camera memory, any card | released v0.29 | looks need the card | research; writes to camera settings memory |
| Recipe as plain XMP fields in each JPEG | released v0.42 | #164 | comment on #164 |

## Other areas

| Item | OM-3 | E140 note |
|---|---|---|
| SD card build: 764-byte flashed loader, everything else on the card | v0.41.1, camera-tested | strongest input so far for #147; their early versions restart-looped, and they dropped an earlier auto-load that could freeze at start-up |
| Opt-in debug log with timings (`DEBUG.TXT` -> `CADLOG.TXT`) | camera-tested | we have only `CRASH.BIN` |
| Exact Python models checked byte for byte in om-emu; a hook list with stock bytes; unused-code and section-order checks | in their suite | adopt case by case |
| Debug shell analysis: names a USB PTP tunnel on the **E-M10 IV** (`0x902B` / `0x902A`), from the xulfr firmware atlas | analysis only | lead for #172 |
| Dial Swap, Auto ISO lowest shutter speed and upper limit on a dial in A | released v0.41 | #41 |
| Peaking menu rows, level line, centre Cross / Ticks | released v0.41 / v0.42 | #148 |
| Crop modes built in as real aspect ratios (AF frames, playback, RAW edit follow) | v0.42 | compare if our XPan / 21:9 shows the same gaps |
| Focus stacking lens unlock | emulator only | not applicable unless E140 has stacking; not checked |
| Fn lever features, COLOR profile rows, Creative Dial | released | no counterpart on the E-M10 IV |
