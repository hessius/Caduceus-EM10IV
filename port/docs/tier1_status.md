# Tier 1 (#39) — per-item status (E140 v1.1)

Labels: `camera-tested` / `emulator-only` / `analysis/guess`. Updated 2026-12-13.

| Item | State | Build | Label | Camera test needs |
|---|---|---|---|---|
| IR R↔B swap | **done** | `--ir-swap` (`feature_ir_swap`, 46 B Sec 6 ext + gated hook) | `camera-tested` 2026-12-13 (v0.4.1-test-all, phase4 §15) | any body (a normal body shows R/B swapped = hook runs); real use needs an IR-converted body |
| 4K bitrate | **partial**: fixed 4K 150 M | `--movie-4k-150` (`feature_movie_bitrate`, 4 data words) | `camera-tested` 2026-12-13 (v0.4.1-test-all, phase4 §15) | 4K 30p clip on a V30 card; check with `ffprobe` / MediaInfo (~150 Mbit/s), playback, 4 GB split |
| Clean HDMI | research: Track A plausible | — | `analysis/guess` | HDMI monitor or capture dongle |
| Aperture ring | not started; E-P7 port exists | — | — | Panasonic/Leica lens with an aperture ring |
| Hybrid shutter | not started; no reference design | — | — | — |
| True Log / Flat | not started | — | — | — |
| Vertical video flag | **done** (#125) | `--video-rot` (`feature_video_rot`, 286 B Sec 6 ext + 2 gated hooks; stacks with `--ir-swap --movie-4k-150`) | `camera-tested` 2026-12-13 (v0.4.1-test-all, phase4 §15) | level / grip-up / grip-down / upside-down clips, `ffprobe -show_streams` (see [video_rotation.md](video_rotation.md)) |

## IR swap
See [ir_swap_analysis.md](ir_swap_analysis.md) § Implementation.

## 4K 150 Mbit/s
`port/patches/feature_movie_bitrate/patch.py` docstring has the full derivation. The E140 table `0x605374c0` has
the E-P7 shape (`[mode] x 0x50 + [fps 60,50,30,25,24] x 0x10 + [quality] x 4`), two readers (encoder setter
`0x603de62b`, size calculator `0x603e4a94`), and the same ulMaxBitrate branch layout at `0x603de8f4..0x603de929`
(250 M / 200 M / 105 M). `verify_movie_bitrate.py` checks that only the three 4K F cells and the ceiling imm change.
Not done: the per-slot SF/F/N picker (upstream `movie_quality`), which needs a movie slot-editor menu row.
Not proven on E140: that the H.264 level is fixed by the 2160-line height and not by the bitrate (true on E-P7 per
upstream). Failure mode: the recording stops with a card or encoder error. That is display/record only; nothing is written to flash.

## Clean HDMI (Track A recon, static)
- E140 keeps the TruePic VIII Record-Mode logic: sid 1276 (validator `[1,2]`, record #1112 `0x604d45b4`) is read
  together with sid 44 and sid 305 at `0x60e951dd`, `0x60e9530c`, `0x60e95ac9`, `0x60e969b4`, `0x60e9b949`
  (and about 35 other `mov 1276,d0` sites, `fw.py find 2cfc04`).
- A picker state exists: group-8 state `0x149` `{type 5, sid 1276, viewer 0x19, label 0x4c}` at `0x6117f46c`.
  OK-table entries `{1276, …, 8, 0, 0x149}` at `0x6112cfa8` and `{1, 1276, 0, 0, 0xe, 0x31, 0}` at `0x6112fde0` /
  `0x6112fea0`.
- **No menu row:** there is no 36-B row-info record for sid 1276 anywhere in `0x100` (a pattern search for
  `{u16 1276, n, n, 0, 4, label, strtab}` finds nothing; the D1 records at `0x611454c8` have that shape). So
  the setting is unreachable on stock E140. Track A = add the row the `feature_min_ss` way: column list copy +
  row-info record (label/help string ids for "Output Mode" / Record / Monitor still to find in the OSD
  resource; the help text "Record Mode — Outputs video only, with no info display" is at `0x101+0x5d2302`) + OK entry
  `{…, 8, 0, 0x149}` to the existing picker state.
- om-emu models HDMI only on E143/E146/E147, so the overlay result can only be checked on the camera.
- E-P7 notes (`refs/caduceus-ep7/docs/VIDEO_HIDDEN.md` §1): stock Record Mode = dual output with the Recorder flag set
  and needs sid 44 == 1 (movie). A stills-mode clean feed needs the 1-byte/2-byte probe edits there, mapped to E140.

## Aperture ring
`refs/caduceus-ep7/docs/APERTURE_RING.md` (also only emulator-verified upstream): 3 hooks, in the lens-request
dispatcher, the status parser and the AE aperture read, about 220 B in the Sec 1 + Sec 7 tails. The Sec 1 tail is full on E140, so the
code would go in Sec 7 or behind a gate. Worth porting only with a ring lens available for the camera test.
