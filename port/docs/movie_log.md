# Movie Log profile (#124, `feature_movie_log`, `--movie-log`)

**WARNING: the rc3 form of `--movie-log` (hook + Sec 7 gate) boot-looped on camera (`camera-tested` 2026-12-15, phase4_hardware.md §27). The in-place form below has never been on a camera. Movie-log has never worked on camera. Do not ship until a camera boots it.**

Labels: `camera-tested` / `emulator-only` / `analysis/guess`. Nothing here is `camera-tested` yet.
Upstream background (E-P7, re-derived below for E140, no address copied): `refs/caduceus-ep7/docs/VIDEO_LOG.md`,
`MOVIE_COLOUR.md`, `LOG_VIEW_ASSIST.md`.

## Verdict

E140 v1.1 still carries the OM-Log400 bodies' hidden movie picture modes: **Flat (effect id 2000) and OM-Log
(id 2001)**, each with its own gamma curve, an identity tone curve and the picture parameters zeroed. No E140 menu
sets them. `feature_movie_log` makes **movie mode + picture mode Muted** record with id 2001 (OM-Log). Stills Muted
and every other movie picture mode stay stock. One in-place 19 B rewrite of the +929 writer (no hook, no gate, no tail code); no RAM, no new menu, no
LOOKS.BIN change. Without `--movie-log` the image is stock at every site.

Rejected route: a flat curve through the per-look base curve (`feature_gamma`, `0x603bbdd0`). It would only swap the
RGB gamma: the luma tone curve, contrast, saturation and sharpening of the picture mode would still apply, and it
needs a Caduceus look in movie (ART or Color Creator). The firmware's own id 2001 resets all of these. If movie passes
through `0x603bbdd0`, `gm_hook` finds no look for Muted and leaves the stock (log) pointer alone (`analysis/guess`).

## Chain on E140

| Step | E140 site | Fact | Label |
|---|---|---|---|
| Hidden properties | `0x4501` (type) / `0x91b1`[0] (mode 254 Flat / 255 Log) | registered at `0x604e3c00` → `0xa2735538` / `0xa273553c`; validation `0x6031ab36..` (tags `E_MovPicModeType` `0x604e2579`, `E_MovPicMode` `0x604e258e`), movie check `0x6031c00f` (`E_MovPicMode_MovieMode` `0x604e286e`, A+332 u32 == 1) | `analysis/guess` |
| +929 writer | `0x6031c64e` (sole caller `0x6033471f`, `call [a2],4`; a0 = message A, a1 = rec68+13) | A+352 == 1 && A+353 == 254 → 1; == 255 && A+8 == 0 → 2; else 0. Stores `movbu d0,(a1)` at `0x6031c678` | `emulator-only` (matrix) |
| Picture mode in rec68 | rec68+32 = prop `0x9481` (via `0xa2735508`, writer `0x6032a54f`, called at `0x603346c2` before the +929 call) | E-P7 used rec68+29; on E140 rec68+29 is the CC Highlight (`0x3719` via `0xa2735560`) | `analysis/guess` |
| Record | rec68 copied to record +916, so +929 = rec68+13; picture mode A+354 = record +294 | mapper wrapper `0x60324f75`: b6 = record +929 ∈ {1,2} | `analysis/guess` |
| Mapper | `effect_key_map` `0x603570f3`: b6 1/2 → 2000/2001 before the picture-mode/ART cases | | `emulator-only` |
| Gamma | `gamma_select` `0x603bb8fd`: 2000 → `0x604f57a8`, 2001 → `0x604f59a8` (handlers `0x603bbbc7` / `0x603bbbd0`); stock modes → `0x604ef3a8` | | `emulator-only` |
| Job setup | `0x60361cfa`: id 2000/2001 zeroes the picture parameter block (`+4716`, `+5056..`) | as E-P7 `0x60353fc7` | `analysis/guess` |

Curve shapes (output at 0..−8 EV below clip) are byte-identical in shape to the E-P7 tables:
standard `0x604ef3a8` 1.00 .883 .673 .461 .274 .159 .087 .045 .022; Flat `0x604f57a8` 1.00 .876 .737 .599 .461 .325
.215 .135 .078; **Log `0x604f59a8` 1.00 .888 .760 .634 .510 .382 .273 .184 .106** (about 12.4 % output per stop).

## Patch: in-place rewrite (no hook, no gate)

The rc3 form (5 B hook at `0x6031c64e` -> gate in the Sec 7 tail `0x61378e30` -> `ml_e` in the Sec 6 extension) boot-looped
on camera: Sec 2 code reached Sec 7 before Sec 7 was copied (E140 loads 1..9; `movie_log_bootloop.md`,
`load_order_check.md`, `analysis/guess`). The current patch has no jump out of Sec 2 at all (`analysis/guess` until a
camera boots it):

`0x6031c64e..0x6031c661` (19 B, Sec 2, the first part of the +929 writer) is rewritten in place; source
`port/patches/feature_movie_log/movie_log_inplace.s`, assembled by `patch.py`, which asserts the stock bytes
`266001f172f042a001c92049f042fac8fe00c9` and that the assembled result equals the analysed
`fa004c01a001c923f84113a003c91c8002ca19`:

    mov (332,a0),d0; cmp 1,d0; bne 0x6031c677      ; A+332 == 1 (movie)
    movbu (19,a1),d0; cmp 3,d0; bne 0x6031c677     ; rec68+32 == 3 (Muted)
    mov 2,d0; bra 0x6031c678                       ; -> store d0, retf [a2],4

Exits join the stock `clr d0` (`0x6031c677`) and `movbu d0,(a1); retf [a2],4` (`0x6031c678`). Clobbers d0 and flags
only; no MDR, stack or RAM. `0x6031c661..0x6031c676` become unreachable stock bytes (sole caller `0x6033471f`, no outside
branch into the span; independently decoded in `load_order_check.md`). Config: `e140.json` `hooks.movie_log_hook`
(`trigger_pm` 3, `mode` 2; mode 1 would select Flat, id 2000; `inplace_*` fields).

**Behaviour change vs stock:** a stock type-1 request (hidden Flat/Log MovPicModeType, `A+352`/`A+353`) is now ignored.
No E140 menu can create one. **"3 = Muted" is still unproven on E140** (inferred from the E-P7 camera log).

The old hooked form is kept only for layout `legacy-frozen` so the `v0.5.0-rc3` recipe still rebuilds byte-identically
(`check_frozen_layout.py`); it cannot be used for a new `--release`.

No gate pool is used any more, so the stack `full-ux --sharp-off --movie-log --movie-4k-150` places all its gates in the
Sec 2 tail and Sec 6 extension (see the gate table in `movie_log_bootloop.md` section 10).

## Behaviour and limits (`analysis/guess` until camera-tested)

- Movie Muted records with the log curve; the live view in movie Muted is log too (no View Assist, out of scope).
- AE is unchanged: the firmware's OM-Log AE offsets key on the hidden properties, not on +929. Grey metered by stock
  AE lands near 0.63 (8-bit ~162). Use about −1 to −2 EV exposure compensation.
- Contrast/sharpness/saturation/gradation of Muted are ignored (the firmware zeroes them for 2000/2001).
- The settings message is evaluated per message, as for the stock hidden mode; nothing is stored, the hidden
  properties stay stock. Stills (including stills taken in movie mode) should not reach 2000/2001: the other mapper
  callers are still converters; `0x603f9cdf` clears b6 explicitly, `0x603f78d6` never writes it (its input block
  being pre-cleared is not traced). Same shape as E-P7, where stills hard-wire b6 = 0.
- 8-bit H.264: about 31 codes per stop, banding when graded hard (as OM-Log400 on the E-M1 II).
- The movie clip's picture-mode metadata most likely still reads Muted.
- Risk: the E140 never shipped this mode, so stage tables for 2000/2001 on this body were never exercised by Olympus.
  Failure is expected to be a wrong-looking clip or a stopped recording; recover by switching off Muted.

## Verification

`port/scripts/emu_harness/verify_movie_log_emu.mjs` (wired into `test_em10iv_emu.mjs`, `emulator-only`): bytes (in-place 19 B, no gate);
stock chain mapper/gamma for 2000/2001; real `0x6031c64e` patched vs unpatched over 19 cases (only movie + Muted
changes the +929 byte, to 2; everything else 0, registers equal). om-emu cannot record a movie, so the clip itself is camera-only.
Camera checklist: `test_logs/phase4_hardware.md` §22.

## Camera status (2026-12-15, `camera-tested`)
The in-place version (`v0.5.0-rc4`) boots on camera with no loop, and Muted in movie mode is clearly flatter than Natural: the Log look works on camera and picture mode value 3 = Muted is confirmed on E140 for movie. 4K 150M playback stutters in camera only; the file is complete (`known_issues.md`). Still NOT reported: stills in Muted, and FHD. See `test_logs/phase4_hardware.md` section 29.
