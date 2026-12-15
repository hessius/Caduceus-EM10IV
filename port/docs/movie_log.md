# Movie Log profile (#124, `feature_movie_log`, `--movie-log`)

**WARNING: `--movie-log` boot-loops on camera in rc3 (`camera-tested` 2026-12-15, phase4_hardware.md §27). Do not ship.**

Labels: `camera-tested` / `emulator-only` / `analysis/guess`. Nothing here is `camera-tested` yet.
Upstream background (E-P7, re-derived below for E140, no address copied): `refs/caduceus-ep7/docs/VIDEO_LOG.md`,
`MOVIE_COLOUR.md`, `LOG_VIEW_ASSIST.md`.

## Verdict

E140 v1.1 still carries the OM-Log400 bodies' hidden movie picture modes: **Flat (effect id 2000) and OM-Log
(id 2001)**, each with its own gamma curve, an identity tone curve and the picture parameters zeroed. No E140 menu
sets them. `feature_movie_log` makes **movie mode + picture mode Muted** record with id 2001 (OM-Log). Stills Muted
and every other movie picture mode stay stock. One 5-byte hook (gated) and 40 B of code; no RAM, no new menu, no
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

## Hook

`0x6031c64e` `266001f172` (`mov 352,a2; add a0,a2`) → section gate (Sec 2 site, code in the Sec 6 extension) → `ml_e`
at `0x6122bc00` (window `0x6122bc00..0x6122c000`, 40 B used). `ml_e`: A+352 == 0 (no stock request) and A+332 == 1
(movie) and rec68+32 == 3 (Muted) → d0 = 2, join `0x6031c678`. Otherwise the displaced pair, resume `0x6031c653`.
Clobbers d0/a2 (a2 restored by the stock `retf [a2],4`) and flags, like the stock body. Config: `e140.json`
`hooks.movie_log_hook` (`trigger_pm` 3, `mode` 2; mode 1 would select Flat, id 2000).

Gate pool: in the full stack (`caduceus_both_full_ux_movie_log`: v0.4.1 + ir_swap + movie_4k_150 + movie_log) the
Sec 2 and Sec 7 gate pools are full; `section_gate.POOLS` gained the Sec 1 tail (copied first) as a last resort,
and the 24 B gate lands at `0x60210078`. Existing builds place their gates as before (the new pool is last).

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

`port/scripts/emu_harness/verify_movie_log_emu.mjs` (wired into `test_em10iv_emu.mjs`, `emulator-only`): bytes and gate;
stock chain mapper/gamma for 2000/2001; real `0x6031c64e` patched vs unpatched over 19 cases (only movie + Muted
differs, gate closed = stock, registers equal). om-emu cannot record a movie, so the clip itself is camera-only.
Camera checklist: `test_logs/phase4_hardware.md` §22.
