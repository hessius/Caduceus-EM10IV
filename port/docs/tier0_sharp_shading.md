# Tier 0 — Sharpness Off and Shading Comp (`E140` v1.1, #38)

**Status (2026-12-13):** Sharpness Off built as `feature_sharp_off` (build flag `--sharp-off`); forced −5
`camera-tested` on v0.4.0-rc1 (EXIF SharpnessSetting −5, visual pass). #119 on-camera row (§5) `emulator-only`. Shading Comp: stock feature, `NOT_APPLICABLE` as an unlock.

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
  used. Color Creator looks are excluded (v0.4.1, #115): in builds with a Color Creator entry, `sh_get` reads
  picture mode `0x9481` after `resolve_look` and returns the stock value for mode 9. −5 is outside CC's
  −2..+2 and was a prime suspect for the CC + RAW capture hang (`cc_quick_menu.md`). ART-only builds compile
  the check out (byte-identical to v0.4.0).
- Scope: stills only, Caduceus ART looks only. Color Creator, unassigned ART slots, other picture modes, no LOOKS.BIN, live view:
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

## 5. On-camera row (#119, `emulator-only`)

**Picture Mode → ART n → right → Sharpness** (page 2 of the ART submenu, under Glow), built by `feature_art_ux`
whenever `feature_sharp_off` is in the build. Values and what the capture snapshot gets while a look is active:

| Row | Stored | Capture Sharpness | Gain index (class 1) | Gain |
|---|---|---|---|---|
| Look (default) | 0 | −5 | 0 | 0 |
| Off | 1 | −5 | 0 | 0 |
| Low | 2 | −3 | 2 | 64/256 |
| Med | 3 | −1 | 4 | 184/256 |
| Camera | 4 | stock (the camera's own Sharpness) | 5+ | 256 |

"Look" behaves as Off until LOOKS.BIN carries a per-look sharpness (the OM-3 pack already has `sharpness`). Global
row like the other ART rows (one value for every slot). No LOOKS.BIN / unassigned slot / non-ART mode: stock.

How the 9th row was unblocked (all `analysis/guess` + om-emu, see `verify_sharp_menu_emu.mjs`):

- **Popup page.** Group-8 states are found by a linear search by state id (`0x60e413de`, group table
  `0x611822d4`: `{group, ptr, count}` × 13; group 8 = `0x6117d24c`, 421 × 24 B). Dropping the stock Add-Effect rows
  left 31 states unreachable: `0x16f..0x194`, `0x1bc`, `0x1be`, `0x1bf` (type 4, viewer 54; only the ART submenu
  action lists reference them). State `0x18b` (Pin Hole III's Add Effect) is rewritten in place to
  `{0x18b, 5, 877, 0x19, 0x76, 0}`.
- **Popup descriptor.** Descriptors are found by label id, linear search over 115 × 24 B at `0x611bd50c`; the only
  reader is `0x60e898e0` (`add 0x611bd50c,a2` @ `0x60e89902`, `cmp 115,d2` @ `0x60e89918`). The table is copied to
  `0x6122a100` (Sec 6 ext, same section as the reader) with descriptor `0x76` appended; base and count are
  re-pointed. The copy carries the in-place Grain/Halation/split/Glow descriptor edits byte for byte.
- **Storage.** Every sid 0..1644 has registered storage (om-emu registry `0xa26ffa88 + (key>>4)*8` =
  `{count<<16 | key, data}`) and the sid ranges are hard-coded, so no new sid. Per-ART keys `0x44D1` / `0xF5E1` /
  `0xF5F1` have 25 entries but E140 ART filters are idx 0..9 and 19..24 (`hw_pm` 100..109, 119..124): idx 10..18
  belong to filters this body lacks and no sid maps them. sid 877 (Pin Hole III Add Effect, `0xF5F1` idx 5, dropped
  from the ART submenu) is re-pointed to `0xF5F1` idx 10 (`0x6250cc1d` in om-emu). The capture builder
  (`0x602b9xxx`) and RAW develop (`0x60c66xxx`) read `0xF5F1` only at idx 5/21/22 by key, never through the sid.
  Validator record 539 (`[0, 3]`) now points at the stock `[0..4]` list (count 5).
- **Side effect.** Without LOOKS.BIN the stock live-view ART sidebar still offers Add Effect on row 2; for
  Pin Hole III that row now edits the Sharpness byte, and Pin Hole III's real Add Effect stays at its stored value
  (default none). With LOOKS.BIN that row is Grain on every filter.

**Room for more rows:** 30 spare states, 11 more descriptors (count immediate ≤ 127), and 2 more items per ART
page under the 12-item cap (kept ≤ 1 + 9 appended). Each new row needs its own storage sid: the same pattern
(another dropped Add-Effect sid → a free per-ART slot, e.g. `0xF5F1` / `0xF5E1` / `0x44D1` idx 11..18). If the
12-item cap bites, Custom Menu rows (`feature_min_ss` pattern) use the same group-8 picker machinery.

**om-emu result (`emulator-only`, `verify_sharp_menu_emu.mjs` on the full-art `--sharp-off` build):** the row
draws "Sharpness: Look"; right opens the popup; Look/Off/Low/Med/Camera commit to sid 877 = `0xF5F1[10]` (idx 5
untouched) and the row reads each back; the capture site then returns −5/−5/−3/−1/stock; Glow's popup still
commits; S1/S2 afterwards. Not checkable in om-emu: persistence across a power cycle (no S-NVRAM model for E140).

**Camera test (add to the `--sharp-off` plan, §4):** the row is on page 2 of every ART submenu and reads Look on a
flashed camera; Off/Low/Med/Camera visibly change a look shot (Camera = sharpened like the non-flag build, Low and
Med in between); the value survives a power cycle; Pin Hole III without LOOKS.BIN still shoots.
