# Tier 0 — Sharpness Off and Shading Comp (`E140` v1.1, #38)

**Status (2026-12-13):** Sharpness Off built as `feature_sharp_off` (build flag `--sharp-off`), `emulator-only`;
not camera-tested. Shading Comp: stock feature, `NOT_APPLICABLE` as an unlock.

## 1. Shading Comp

Stock E140 has the setting: sid 61, key `0x8c21`, validator record #299 `[0, 1]`, OSD string "Shading Comp."
(`0x101+0x5af706`). It is a normal Custom Menu setting on the E-M10 IV, so there is nothing to unlock and no
module. It is global, not per look (`analysis/guess`; menu row not re-walked in om-emu).

## 2. Sharpening on E140: why looks are sharpened (`analysis/guess`, disassembly)

Same pipeline as E-P7 (`refs/caduceus-ep7/docs/SHARPENING_OFF.md`), re-located on E140:

| Step | E140 | Notes |
|---|---|---|
| Capture snapshot | `0x602b6f80` `mov 0x8119,d0` → `0x602b6f86` `call prop_getter,[d2,d3],12` → `movhu d0,(24002,a0)` | key `0x8119` = sid 7, idx 0 |
| Converters | `0x603f0e96`, `0x603f340e`, `0x603f5f4b`, `0x6060e01e`: capture+24002 → params+5522 | |
| Packer | `0x60362bf8`: params+5522 → request+1795 | |
| Gain helper | `0x603b968f`: `index = base[class] + (s8)req+1795`, clamped 0..10; `gain = table[index]` | identical code to E-P7 `0x603ac012` |
| Tables | base `0x6050d6c2` = 6,5,4,4,6,7 (alt 5,5,4,4,5,6); gain = 0,16,64,112,184,256,… | |
| Class | job-key hash `0x6052f57c`; unknown keys → class 1 (base 5) | ART job keys are not in the hash |

So every ART-hosted Caduceus look runs at index 5 + Sharpness, which is full gain at Sharpness 0. Only index 0
is zero gain: Sharpness ≤ −5 on class 1.

Other readers of capture+24002: `0x602b8f9f` (copied into an info struct, likely EXIF / playback INFO) and the
in-camera RAW develop path `0x60c65xxx` (not hooked). Live view fills params+5522 itself (`0x6031d32c`,
getter idx = picture mode), so **live view stays sharpened**, as on E-P7.

## 3. `feature_sharp_off` (`--sharp-off`)

- Hook: `0x602b6f86` (7 B) → `jmp sh_get; nop; nop`, through a section gate (Sec 2 site; gate template in
  `section_gate.py`, placed by the allocator, at `0x6055b7c4` on current main).
- Code: `sh_get`, 37 B at `0x6122ae00` (Sec 6 ext; module range `0x6122ae00..0x6122af00`). It replays the stock
  getter, then calls core `resolve_look`. With a look active (LOOKS.BIN loaded, current ART slot assigned) it
  returns −5; otherwise it returns the stock value. It then resumes at `0x602b6f8d`.
- Why −5: it is the smallest value that reaches index 0 for class 1 (base 5, the ART keys), the value E-P7 t1
  used. Builds with a Color Creator entry (#117) also resolve CC looks; the CC job key's class is not checked
  yet. If its base is 6–7, −5 leaves a little gain, so check this before shipping `--sharp-off` with CC.
- Scope: stills only, Caduceus looks only. Unassigned ART slots, other picture modes, no LOOKS.BIN, live view:
  stock.
- Build: `build_em10iv.py --release <tag> --film-entry full-art --sharp-off`; `--package-all` builds
  `caduceus_art_ux_sharp_off`.

**om-emu result (`emulator-only`, `verify_sharp_off_emu.mjs`):** om-emu does not run the still-capture pipeline,
so the patched site is executed directly after a real boot. The path is site → gate → `sh_get` → resume, with
d2/d3/a2/a3/sp preserved:

| Case | Result |
|---|---|
| A. LOOKS.BIN + ART 1 (slot 0 assigned) | Sharpness 0 → −5 |
| B. LOOKS.BIN + boot picture mode | stock 0 |
| C. no LOOKS.BIN + ART 1 | stock 0 |
| D. as A with COPIED bit 8 cleared | gate stock path, 0 |

**Not proven:** that −5 reaches the JPEG (the chain above is static); how playback INFO and EXIF show −5. The
E-P7 risk notes apply: a display table indexed by Sharpness would crash INFO. E-P7 t1 had the same open point.

## 4. Camera test plan (`--sharp-off` build)

Same tripod scene throughout (fine text, a dark-on-bright edge), ISO 200, same exposure.

1. Boot; Setup → Firmware shows the build version.
2. ART slot with a look: shoot once on a `--sharp-off` build and once on the same release without the flag (or
   compare with an unassigned ART slot / Natural at Sharpness 0). The look shot must be softer with no halo rim.
   Repeat at ISO 3200.
3. Natural (Sharpness 0 and −2) and an unassigned ART slot must match the non-flag build.
4. Play every shot back and cycle all INFO pages: no hang, sane text.
5. `exiftool -Olympus:Sharpness -Olympus:PictureMode*` on a look JPEG: expect −5 or an odd value.

Failure modes: no difference in 2 → the capture read is not the route (fallback: hook the packer
`0x60362bf8`); a hang in 4 → a display table is indexed by Sharpness (keep the stored value in range and patch
request+1795 at the packer instead).

## 5. On-camera row (follow-up)

The user's preferred control is a per-slot ART submenu row "Sharpness: Camera / Off". Blocked for now:

- Each ART submenu popup page reads its value from the sid fixed in its group-8 state
  `{state, 5, sid, viewer 0x19, label, 0}` (e.g. state 0x195 → sid 461, table entries around `0x6117d36c`).
  All 8 usable pages (0x195–0x19c = Monochrome Color Filter / Monochrome Color, keys `0xDD61`/`0xDD71` idx 0..3)
  are taken.
- Those rows store one global byte each, not per slot.
- No free storage sid found. The dropped Add-Effect sids are live per-ART effect selectors (key `0x44D1` /
  `0xF5E1` / `0xF5F1` indexed by ART filter, all 16 E140 ART indices exist). sid 465 / 1016 (`0xDD81`) are read
  by a stock list builder (`0x602b9701`) and sit in a condition table with ART-bracket-style sids
  (`0x61196f60`). sid 460 has its own stock page.
- A 9th row needs a relocated group-8 state table plus a storage sid proven unused by an om-emu read trace.
  sid → key table: `0x604d8814` (4 B per sid, `{u16 key, u16 idx}`).
