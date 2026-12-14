# Vertical video: rotation matrix in the MOV video `tkhd` (#125, E140 v1.1)

Labels: `camera-tested` / `emulator-only` / `analysis/guess`. Written 2026-12-13. **`camera-tested` 2026-12-13: PASS** (v0.4.1-test-all `86c652a7…`, phase4 §15).

Build flag `--video-rot` → module `feature_video_rot` (`port/patches/feature_video_rot/`). The design is a port
of `refs/caduceus-ep7/docs/VIDEO_ROTATION.md` + `patches/v026_rot/`, which upstream also only checked in an
emulator. Every E140 address below was re-derived on E140 bytes (`fw.py dis/xref/find`), not copied from E-P7.

## What it does
A clip started with the camera held vertically (or upside down) gets the matching QuickTime display matrix in
its video track header, so players show it upright. Pixels, file layout and stored width/height stay
unchanged; only the 36 matrix bytes of the video `tkhd` differ from stock. A level clip is byte-identical to stock.

| Piece | Site (stock bytes) | Resume | Does |
|---|---|---|---|
| `rot_disp` | AVM command dispatch `0x603e0f40` `f8 20 04 f0 f4` = `mov (4,a0),a0; jmp (a0)` (a0 = jump-table entry) | `jmp (a0)` | REC_START case `0x603e0f5b`: getter → latch (3/6/8 kept, else 0), then the stock case. REC_FREE case `0x603e0f87`: the stock case replayed (log, `mov a2,a0`, `call 0x603e12f1,[d2,d3,a2,a3],32`), latch = 0 (d0/d1 kept), `jmp 0x603e0f9a`. Every other command: `jmp (a0)` |
| `rot_mat` | video tkhd serialiser `0x61308ad0` `fa d0 90 00 43 04` = `add 144,a0; mov a0,(4,sp)` | `0x61308ad6` | replays the 6 B, writes all 9 matrix words from the latch |

Code: 286 B at `0x6122b400..0x6122b51e` (claim `0x6122b400..0x6122b580`, agreed with the v0.4.x integrator).
Both sites go through `section_gate.py` templates (Sec 2 / Sec 7 sites → Sec 6 ext code). The dispatch gate
needs no jump back (19 B), so `--video-rot` stacks with `--ir-swap` and `--movie-4k-150`: in that stack the
dispatch gate takes the 24 B Sec 7 span `0x61378c68`, the tkhd gate `0x61378e14`, and 32 B of the Sec 7 pool
stay free (`--package-all` target `caduceus_art_ux_tier1_rot`).

History: the first build (`v0.4.1-test-rot` recipe) hooked the two `call` sites `0x603e0f69` (REC_START) and
`0x603e0f95` (REC_FREE) instead, with a 26 B gate each, which ran the Sec 7 gate pool out when stacked with
`--ir-swap`. Their `e140.json` entries stay so that recipe still rebuilds with `--from-edits`.

## E140 evidence (`analysis/guess` unless marked)
- **Muxer:** `CAvpiM4mMp4TrakVideo` string `0x613714a8`; identity constants (mvhd `0x61370dac`, audio `0x61370f30`,
  text `0x61371108`, tmcd `0x61371308`, **video `0x613714d8`**). The only xref of the video constant is the tkhd
  builder `0x61307dd1` (9-word copy loop `0x61307dfe..06`, memcpy to this+144+48 at `0x61307e94`, W/H as 16.16
  to +84/+88 at `0x61307e9b..0x61307eaa`). Nothing touches the matrix between copy and write.
- **Serialiser** `0x61308ab6` (only caller `0x61308869` in the trak write `0x61308810`, vtable word `0x61371610`):
  big-endian writes; matrix = 9-word loop `0x61308ca5..0x61308ce5` over `(4,sp)+48`. The `bcs 0x61308ad0` at
  `0x61308ac5` targets the hook start, so the 6-byte site is safe to replace.
- **Dispatcher** `0x603e0eec` (AVM command loop, strings `[AVM] REC_START` `0x60535ec1`, `[AVM] REC_FREE` `0x60535ee0`):
  hashes the command into the 32-entry table `0x60536088` `{u32 id, u32 case}` (id 2 → REC_START case `0x603e0f5b`,
  id 4 → REC_FREE case `0x603e0f87`) and jumps through `0x603e0f40`; the only branch to that site is the `beq` at
  `0x603e0f28` (to its first byte), nothing branches into it. Each case logs (`0x603e1dc0`), does `mov a2,a0`,
  calls the handler, `jmp 0x603e10f2` (`mov d0,d3`). The REC_START handler `0x603e1160` reads only a0.
- **Orientation getter** `0x6006d167` (`mov (0x6203c89c),d0; cmp 1,d0` → 1 if mute, else `movhu table[(0x6203c8a0)]`,
  table `0x61b21834`, `retf`): clobbers d0 and a0 only. Stills call it the same way (`0x602b868b` → capture `+24160`,
  `0x6030429c`). In om-emu's memory the table reads `0x0b,1,6,3,8,0`: sensor state 1/2/3/4 → EXIF 1/6/3/8 (`emulator-only`).
- **Latch byte `0x6203c8ba`:** padding between the u16 `0x6203c8b8` (all seven references are `movhu`) and the u32
  `0x6203c8bc`. No 32-bit literal names `0x6203c8b9..bb` at any byte offset in any of the 8 address aliases (re-checked
  by `patch.py` on every build). Inside the reset clear `0x6002046d(0x62038100, 0x6203c934)` (`0x60020059`), so it
  starts at 0. Cached store, like the E-P7 port (the line is shared with live sensor statics).
  Not proven: that no code reaches it through a computed pointer or block copy (a write would have to land
  exactly 3/6/8 between REC_START and the moov write to rotate a clip).

## Emulator results (`emulator-only`, `verify_video_rot_emu.mjs`, also in the regression)
om-emu records no movie and does not run the orientation module (its statics stay 0 after boot), so the checks
drive the real code with debug calls after a full boot of the patched image; "stock" is the same site with the
section gate closed (the gate then runs the relocated stock bytes).
- **D** dispatch: every jump-table entry (21 distinct cases) reaches its case with the stock registers; the
  latch is touched only by REC_START (REC_FREE is checked by F, since its case is replayed).
- **S** REC_START, 72 cases (real table states 1–4, forced unknown codes incl. `0x103`/`0x106`/`0xffff`, mute
  on/off, stale latch): latch right, neighbour bytes untouched, every register at the callee's entry and at
  the resume equal to the stock path.
- **F** REC_FREE, 6 cases: the replayed case calls the handler with the stock registers; latch 0 afterwards, handler's d0 kept, registers at `0x603e0f9a` equal.
- **M** tkhd, 36 cases (3840×2160 and 1920×1080, latch 0/1/3/6/8/2/7/0x86/0xff, fresh or stale rotated struct):
  output box equals stock except the 36 matrix bytes; identity output equals stock bytes; struct changed only
  in the matrix words; d0/d2/d3/a2/a3/sp equal.
- **Q** sequence: start(6) → two rotated writes (moov rewrite / chapter) → free → identity; start(level) → identity.
- **X** direction: the emulator's matrix bytes in a scratch 3840×2160 MOV (ffmpeg): ffprobe rotation 0 / −90 (6) /
  +90 (8) / −180 (3); the upright frame matches PIL's EXIF transpose for the same code (RMS 0.27 vs 129 for the
  opposite direction). This proves matrix = EXIF meaning; that movies share the stills' sensor frame is for the camera.
- **W** write-probe: no write to the latch over boot, live view, menu, mode dial 0–8 and a still. Weak, since
  the orientation module itself does not run in om-emu.

## Not proven (camera test settles)
- The orientation task runs in movie mode and REC_START arrives at the press (if not: clips stay sideways = safe).
- The moov is written before REC_FREE (if not: sideways = safe).
- Chapter split (>4 GB), in-camera trim, time-lapse movie, camera playback of rotated clips, other players.

## Camera test (no special equipment)
1. Level clip: `ffprobe -show_streams` shows no rotation; plays on camera and computer as today.
2. Vertical clips, grip up and grip down: one −90, one +90; each plays upright on a computer and a phone.
   If both are upside down, 6 and 8 need swapping.
3. Upside-down clip: ±180.
4. Level clip straight after a vertical one: no rotation (latch cleared).
5. Start vertical, rotate during the clip: keeps the start orientation (by design).
6. Rotated clip plays on the camera.
Failure handling: a clip that will not play → keep it, pull the battery if hung, shoot a level clip; if that
fails too, flash `restore/E1409999.BIN`. A sideways clip is the safe failure.
