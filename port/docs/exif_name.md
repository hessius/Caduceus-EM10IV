# E140 v1.1 Still-Capture EXIF Look Name (`feature_exif_name`) — RE Findings & Implementation Spec

**Status summary:** All firmware disassembly, tag tables, call graphs, and hook ABI analysis below are `analysis/guess` (verified directly against stock E140 v1.1 `0x100`, SHA-256 `5f2bfb36…ade1fa5`). Real-camera stock EXIF baselines (`PC020039.JPG` / `PC020039.ORF`) are `camera-tested` stock captures. Space-budget numbers are `emulator-only` (from `space_budget.py` / `gate_placement.py`). `feature_exif_name` is implemented, on by default in layout v2, and `camera-tested` 2026-12-17 (`v0.5.0-rc11`, JPEG and ORF).

---

## 1. Why Film Sim photos currently show only the old ART mode slot in EXIF

Stock E140 writes Olympus MakerNote tags `PictureMode` (`0x0520`) and `ArtFilter` (`0x0529`) as **fixed numeric SHORT enum IDs** (not ASCII strings), and leaves the standard EXIF text fields `ImageDescription` (`0x010E`) all NULs and `UserComment` (`0x9286`) all spaces:

- **MakerNote `PictureMode` (`0x0520`, tag table `0x604dde24`, `analysis/guess`):** type `3` (SHORT), 4 bytes (`2 × u16`), `cap+0x0c68` (`cap+3176`). Written by `0x6030fd0e..0x6030fe0f` via hash table `0x604dfa54` from `cap+24045` (hardware Picture Mode `0x9481`):
  - ART modes (`100..109`, `119..124`) write `(2, 2)` (`Natural` base + sub-code `2`).
  - Color Creator (`9`) writes `(7, 2)` at `0x6030fd8a`.
- **MakerNote `ArtFilter` (`0x0529`, tag table `0x604ddc2c`, `analysis/guess`):** type `3` (SHORT), 8 bytes (`4 × u16`), `cap+0x0c0c` (`cap+3084`). Cleared at `0x60310e9e`, then populated by `0x603edb7b..0x603edfbb` (and playback ART edit `0x60cab3c0`) by switching on `cap+24045` (`100..124`, jump table `0x60538a54`) and `cap+24776` (variation `1..3`) into fixed Olympus enum IDs (`1` = Pop Art, `2` = Soft Focus, `3` = Pale & Light Color, `4` = Light Tone, `5` = Grainy Film, `6` = Pin Hole, `9` = Cross Process, etc.).
- **In-camera playback EXIF / info screen (`analysis/guess`):** Reads numeric MakerNote tags via `0x60c6421a` (e.g. `0x60c70742..0x60c7076e`: IFD `10` ImageProcessing, tag `0x0520` `PictureMode` → `0xa26a4bd6`; IFD `13` tag `0x1800` → `0xa26a4bd8`; IFD `10` tag `0x0502` → `0xa26a4bda`) and maps enum IDs to OSD string IDs (which `feature_art_ux`'s `osd_str_hook` @ `0x60d0c550` already intercepts in UI/playback). Playback does **not** display `ImageDescription` or `UserComment`.
- **External EXIF readers (ExifTool, Lightroom, Apple Photos, Darktable):** Decode `0x0520`/`0x0529` purely from those numeric Olympus enum IDs, so without standard EXIF text tagging, every Caduceus Film Sim photo appears only as its underlying ART slot (`Pop Art`, `Grainy Film`, etc.) or `Color Creator`.

### Standard EXIF text layout (shared with Caduceus E-P7 & OM-3)

Writing both standard EXIF fields inside `cap` tags **both JPEG and ORF** (both IFD0 and ExifIFD tables emit both tags):

| EXIF Tag | ID | Type | Length | `cap` offset | Stock E140 contents (`camera-tested` `PC020039.JPG`/`.ORF`) | Caduceus active-look contents |
|---|---|---|---|---|---|---|
| `ImageDescription` | `0x010E` | `2` (ASCII) | `32` B | `cap + 1448` (`0x5a8`) | 32 × `0x00` (never written by stock) | `<name>`, NUL-filled through `cap+1479` (max 15 printable ASCII chars from `LOOKS.BIN` `rec+48..63`) |
| `UserComment` | `0x9286` | `7` (UNDEF) | `125` B | `cap + 1660` (`0x67c`) | `cap+1660..1667`: 8 × `0x00` (charset); `cap+1668..1784`: 117 × `0x20` (spaces, filled at `0x6030f68e`) | Keep `cap+1660..1667` unchanged (8 zeros); at `cap+1668` write `"Caduceus <name>"`, space-filled (`0x20`) through `cap+1784` |

When no Caduceus look is active (no `LOOKS.BIN`, unassigned ART slot, non-ART/non-CC Picture Mode, or empty look name), the hook writes **nothing** to `cap` → 100% stock output (Rule 8).

*(Optional `*` modified mark: E-P7 appends `*` when its on-camera look editor modifies a slot. E140 has no look editor; Color Creator trims in `cc_trim.s` return `a1 == E140_CC_REC` (`0x61227bc0`) when Vividness/Highlight/Shadow dials are non-neutral. Default recommendation is clean `<name>`, with an optional `*` check on `a1 == E140_CC_REC` if desired.)*

---

## 2. Verified E140 EXIF Addresses & Tag Table (`analysis/guess`)

### 2.1 Atlas leads verified on E140 v1.1

| Lead name | Verified E140 addr | Section | Verified role on E140 |
|---|---|---|---|
| `cap_exif_template_init` | `0x6030f5ac..0x6030fc2f` | Sec 2 | Initializes static template `cap` at `0x622573d0` once (called from `0x6030e46e`). Writes Make (`cap+1480`, 24 B, key `0x2b41`), Model (`cap+1504`, 17 B, key `0x62f1`), Software (`cap+1522`, 32 B), CameraID (`cap+2172`, 32 B, key `0x8f11`), and UserComment spaces (`0x6030f68e`). Never writes `cap+1448`. |
| `~usercomment_fill` | `0x6030f68e` | Sec 2 | **Verified.** `mov 1668,a0; add d3,a0; mov 32,d1; setlb; movbu d1,(a0); inc d0; inc a0; cmp 117,d0; lcs` — fills `cap+1668..1784` (117 B) with ASCII spaces (`0x20`). |
| `cap_exif_template_copy` | `0x6030e491` | Sec 2 | Clones 6,739 u32s (26,956 B) from static template `0x622573d0` into per-capture `cap` (`a0`). Callers: `0x602b6f55`, `0x60c6489f`, `0x60c64d05`, `0x60cab061`. |
| `cap_exif_setup_wrap` | `0x6030e4a4` | Sec 2 | Thin wrapper `call 0x6030fc2f,[d2,d3,a2,a3],16; ret [],4`. |
| `cap_exif_setup` | `0x6030fc2f..0x6031163f` | Sec 2 | **Verified** per-capture EXIF builder (`a0 = cap`, frame `add -856,sp`, `mov a0,(8,sp)`). Equivalent of E-P7 `0x603017f3`. |
| `~cap_copyright_get` | **`0x60310cb4`** | Sec 2 | **Verified hook site.** `call 0x6005e96f,[d2,d3],12` (`prop_getter`, key `0x5ef1`, `d1=0`, `a0=0`). |
| `~artist_copyright_write` | `0x60310cbf..0x60310cde` | Sec 2 | **Verified.** Reads `cap` from `(8,sp)`, writes Artist (`cap+1384`, 64 B, key `0x5f01`) and Copyright (`cap+1554`, 64 B, key `0x5f11`) via `0x60311719`. |
| `~maker_string_write` | `0x60311719..0x60311767` | Sec 2 | **Verified.** Space-pads `(a0, d0)` bytes, copies string prop `d1` (via `0x6005e945`/`0x6005e95c`), NUL-terminates last byte. Also writes `cap+2172` (MakerNote `0x0209` `CameraID`, key `0x8f11`) at `0x6030f784` and `0x6030fd09` (equivalent of E-P7 `0x60301342` — not a separate EXIF setup path). |
| `~variant_exif_copy` | `0x603fb23a` (in `0x603fb1ed`) | Sec 2 | **Verified.** Copies Artist (`cap+1384`, 64 B) and Copyright (`cap+1554`, 64 B) from parent `cap` to variant job `cap` (`0x603fb23a..0x603fb25f`). Does **not** copy `cap+1448` or `cap+1668`. |

### 2.2 Verified E140 EXIF Tag Table (`0x604dc750+`, 12-byte `<HHII` entries `{tag, type, count, cap_off}`)

| Table addr | Tag | Name | Type | Count (B) | `cap` offset |
|---|---|---|---:|---:|---|
| `0x604dc780` | `0x010E` | `ImageDescription` | `2` (ASCII) | `32` (`0x20`) | `0x05a8` (`1448`) |
| `0x604dc78c` | `0x010F` | `Make` | `2` (ASCII) | `24` (`0x18`) | `0x05c8` (`1480`) |
| `0x604dc798` | `0x0110` | `Model` | `2` (ASCII) | `17` (`0x11`) | `0x05e0` (`1504`) |
| `0x604dc810` | `0x0131` | `Software` | `2` (ASCII) | `32` (`0x20`) | `0x05f2` (`1522`) |
| `0x604dc828` | `0x013B` | `Artist` | `2` (ASCII) | `64` (`0x40`) | `0x0568` (`1384`) |
| `0x604dc864` | `0x8298` | `Copyright` | `2` (ASCII) | `64` (`0x40`) | `0x0612` (`1554`) |
| `0x604dc96c` | `0x9286` | `UserComment` | `7` (UNDEF) | `125` (`0x7d`) | `0x067c` (`1660`) |
| `0x604dcb4c` | `0x0209` | MakerNote `CameraID` | `7` (UNDEF) | `32` (`0x20`) | `0x087c` (`2172`) |
| `0x604ddc2c` | `0x0529` | MakerNote `ArtFilter` | `3` (SHORT) | `8` (`4×u16`) | `0x0c0c` (`3084`) |
| `0x604dde24` | `0x0520` | MakerNote `PictureMode` | `3` (SHORT) | `4` (`2×u16`) | `0x0c68` (`3176`) |

**IFD pointer tables referencing `0x604dc780` (`ImageDescription`) and `0x604dc96c` (`UserComment`):**
- All 5 IFD0 descriptor lists (`0x604ddfc8`, `0x604de000`, `0x604de7bc`, `0x604de818`, `0x604dedbc`) include `0x604dc780`.
- All 5 ExifIFD descriptor lists (`0x604de090`, `0x604de124`, `0x604de8a0`, `0x604de918`, `0x604dee4c`) include `0x604dc96c`.
- Confirmed on stock camera files `calibration_evidence/PC020039.JPG` and `PC020039.ORF`: **both JPEG and ORF** emit `0x010E` (32 B) and `0x9286` (125 B).
- Confirmed no code in `0x60300000..0x60400000` writes `cap+1448` (`0x5a8`), and `0x6030f68e` is the sole writer of `cap+1668` (`0x684`), which runs once during template init before capture.

### 2.3 Callers of `cap_exif_setup` (`0x6030fc2f`) — single EXIF setup path?

All still-capture and in-camera edit EXIF generation funnels through `0x6030fc2f` (no second EXIF setup path exists; E-P7's `0x60301342` corresponds to `0x6030f77e` inside `0x6030f5ac` template init):

1. `0x602b89b1` → `0x6030e4a4` → `0x6030fc2f` (normal still capture — same snapshot pipeline as `0x602b6f55` template clone + `0x602b6f86` `sharp_off_hook`, covers JPEG, ORF, RAW+JPEG, P/A/S/M + ART dial).
2. `0x602b8eba` → `0x6030e4a4` → `0x6030fc2f` (alternate still capture / burst path).
3. `0x603f8a32` → `0x6030fc2f` (direct call in capture job finalizer `0x603f89xx` when job type matches `d3`).
4. `0x60c64ad9`, `0x60c657cf`, `0x60cab13d` (Sec 6) → `0x6030e4a4` → `0x6030fc2f` (in-camera playback RAW Data Edit / JPEG Edit / Crop-Resize save paths).

---

## 3. Hook Site `0x60310cb4` Disassembly, Stack Frame & ABI (`analysis/guess`)

### Disassembly around `0x60310cb4` (inside `0x6030fc2f..0x6031163f`)

```asm
6030fc2f: fa fe a8 fc       add   -856,sp          ; ONLY sp decrement in entire function
6030fc33: 92                mov   a0,a2
6030fc34: 43 08             mov   a0,(8,sp)        ; (8,sp) = cap (never overwritten)
...
60310cae: 2c f1 5e          mov   24305,d0         ; key 0x5ef1 (copyright enable)
60310cb1: 90 00             mov   0,a0
60310cb3: 04                clr   d1
; --- HOOK SITE (7 B): 0x60310cb4..0x60310cbb ---
60310cb4: dd bb dc d4 ff c0 0c   call  0x6005e96f,[d2,d3],12   ; prop_getter
; --- RESUME: 0x60310cbb ---
60310cbb: a0 00             cmp   0,d0
60310cbd: c8 22             beq   0x60310cdf
60310cbf: 5c 08             mov   (8,sp),a0        ; cap (confirms (8,sp) == cap)
60310cc1: 80 40             mov   64,d0
60310cc3: fa d0 68 05       add   1384,a0          ; cap + 1384 (Artist)
60310cc7: 2d 01 5f          mov   24321,d1         ; key 0x5f01
60310cca: cd 4f 0a f0 14    call  0x60311719,[d2,d3,a2,a3],20
60310ccf: 5c 08             mov   (8,sp),a0
60310cd1: 80 40             mov   64,d0
60310cd3: fa d0 12 06       add   1554,a0          ; cap + 1554 (Copyright)
60310cd7: 2d 11 5f          mov   24337,d1         ; key 0x5f11
60310cda: cd 3f 0a f0 14    call  0x60311719,[d2,d3,a2,a3],20
60310cdf: 5c 08             mov   (8,sp),a0
...
60311638: fa fe 58 03       add   856,sp           ; ONLY sp increment in entire function
6031163c: df f0 10          ret   [d2,d3,a2,a3],16
```

### Verified ABI & Hook Contract (matching `feature_sharp_off` @ `0x602b6f86`)

- **Displaced instruction (7 B at `0x60310cb4`):** `dd bb dc d4 ff c0 0c` (`call 0x6005e96f,[d2,d3],12`).
- **Context checks for `patch.py`:**
  - `0x60310cae` (6 B): `2cf15e900004` (`mov 24305,d0; mov 0,a0; clr d1`)
  - `0x60310cbb` (6 B): `a000c8225c08` (`cmp 0,d0; beq 0x60310cdf; mov (8,sp),a0`)
- **Replacement at `0x60310cb4` (7 B):** `jmp ex_get; nop; nop` (`dc <rel32> cb cb`), which `section_gate.py` automatically redirects through a **26 B section gate** in Sec 1 tail:
  ```asm
  btst 1,(0xa272e475)
  beq  9f
  jmp  ex_get
  9:
  call 0x6005e96f,[d2,d3],12
  jmp  0x60310cbb
  ```
- **Stack & register state on entry to `ex_get` (via `jmp`, NOT `call`):**
  - `sp` is **identical** to `0x6030fc2f`'s stack frame → **`cap` is directly at `(8,sp)`**! (Verified by full sweep of `0x6030fc2f..0x60311640`: zero `sp` mutations between `0x6030fc2f` and `0x60311638`, and `(8,sp)` is written once at `0x6030fc34`.)
  - `d0 = 0x5ef1`, `d1 = 0`, `a0 = 0` on entry.
  - **Flags:** dead on entry (the displaced `call` clobbers flags; `0x60310cbb` begins with `cmp 0,d0`). Safe for `section_gate.py`'s `btst 1,(0xa272e475)`.
  - **`mdr`:** dead on entry (the displaced `call` overwrites `mdr`).
  - **Live / preserved across `0x60310cb4`:** `d2, d3, a2, a3, sp` MUST be preserved (all standard `call [d2,d3,a2,a3],N` callees preserve them). `d0, d1, a0, a1` are caller-clobbered by `prop_getter` (`0x6005e96f` verified: reads only `d0, d1, a0`; returns `d0`; does not read `a1`).
  - **Exit to `0x60310cbb`:** `ex_get` replays `call 0x6005e96f,[d2,d3],12` with `d0=0x5ef1, d1=0, a0=0` (either before or after `ex_fill`), leaving the stock copyright-enable return value in `d0`, then `jmp 0x60310cbb`.

*(Note: unlike E-P7's rel32-only `call` patch where `cap` shifts to `(20,sp)`, using `jmp ex_get; nop; nop` at `0x60310cb4` matches E140's proven `feature_sharp_off` template in `section_gate.py` directly with zero changes to `section_gate.py`'s gate generator.)*

---

## 4. Resolving the Active Caduceus Look at `0x60310cb4` (`analysis/guess`)

### 4.1 Why `cap` alone is NOT enough for ART variation — and why `resolve_look` + `cap+24045` guard is ideal

Checking all writers of `cap` picture-mode / ART / CC fields before `0x6030fc2f`:
- `cap + 24045` (`0x5ded`): written from `prop_getter(0x9481)` at `0x602b7632` (and in job copy `0x603eef66`, and playback edit `0x60c64xxx`/`0x60c65xxx`).
- `cap + 24048` (`0x5df0`): written from `prop_getter(0xe8f1)` (Color Creator Hue) at `0x602b727e`.
- **`cap + 24776` (`0x60c8`, ART variation):** in normal capture (`0x602b75f3..0x602b7602`), stock calls `prop_getter(0x44c1, 0, 0)` with **`d1 = 0` hardcoded** (Pop Art index only!). The active ART filter's per-filter variation (`0x44c1[prop_idx]`) is only written to `cap+24776` later in `0x603eef99` (from the job record) or in playback RAW edit (`0x60c652f9` → `0x60c661b1` `snapshot_art_filter_settings`).
  - **Consequence:** `cap+24776` does **not** hold the active ART variation for non-Pop-Art filters when `0x6030fc2f` runs at `0x602b89b1`.

### 4.2 Calling `resolve_look` directly (proven in capture task)

- **Availability of `P` and `resolve_look`:** `feature_sharp_off` (`0x602b6f86`, `camera-tested` in v0.4.0-rc1 EXIF) already calls `core.s:resolve_look` in the exact same capture snapshot flow immediately before `0x602b89b1` → `0x6030fc2f` → `0x60310cb4`. Heap state `P` (`0x622ca682` → `0xa1b00000 + (h<<7)`, magic `'E14P'`) is already loaded by `feature_sd_loader` before any capture occurs.
- **`resolve_look` (`core.s:437`) handles BOTH ART and Color Creator:**
  - `call E140_RESOLVE_LOOK,[d2,d3,a2,a3],32`
  - Validates `P` via `p_get`, checks `P_LOOKS_PTR != 0` and `1 <= n <= 32`.
  - Calls lock-free `prop_getter(0x9481, 0, 0)`:
    - If `9` (Color Creator, `ENABLE_CC`): jumps to `entry_cc.s:cc_lookup` → `prop_getter(0xe8f1, 0, 0)` → checks `idx < n` → returns `a0 = P`, `a1 = rec` (or `E140_CC_REC` when CC dials trimmed; `cc_trim.s:231-243` copies bytes `+45..63` verbatim too), `d0 = idx`, `d1 = looks_meta`.
    - If `100..109` or `119..124` (ART Filter, `ENABLE_ART`): maps via `art_slot_tbl` + `prop_getter(0x44c1, prop_idx, 0)` → `slot = base_slot + var - 1` → checks `slot < n` → returns `a0 = P`, `a1 = rec`, `d0 = slot`, `d1 = looks_meta`.
    - Otherwise returns `a0 = 0`.
- **Look name pointer:** Either `a1 + 48` or `(P_LOOKS_PTR, a0) + 112 + (idx << 6)` (both point to the 16-byte NUL-terminated ASCII look name at `rec+48..63`, max 15 chars + NUL, verified in `art_ux.s:235-287`). Using `(P_LOOKS_PTR, a0) + 112 + (idx << 6)` reads directly from the validated immutable `LOOKS.BIN` buffer regardless of `cc_rec`.
- **Recommended playback-edit / ART-BKT cross-check (`cap+24045`):**
  Because `0x6030fc2f` is also called by in-camera playback JPEG Edit / Crop-Resize (`0x60c64ad9`, `0x60c657cf`, `0x60cab13d`, where `cap+24045` is e.g. `2` Natural from the edited photo rather than the live dial), `ex_fill` should cross-check:
  ```asm
  movbu (24045, cap), d1     ; photo's Picture Mode in cap
  prop_getter(0x9481, 0, 0)  ; live Picture Mode
  cmp   d1, d0
  bne   done                 ; skip if cap's mode != live mode (e.g. playback JPEG crop/resize or non-matching ART BKT frame)
  ```
  *(Normal still captures in ART and Color Creator always have `cap+24045 == prop(0x9481)`, and in-camera RAW Data Edit also writes `0x9481` into `cap+24045` at `0x60c652d1`, so both normal captures and RAW-edit Film Sim exports get tagged while playback JPEG crop/resize of a stock Natural photo never gets mis-tagged.)*

---

## 5. Section Load Order & Layout v2 Space Budget (`emulator-only`)

- **Hook site `0x60310cb4` is in Section 2** (`0x6028f800..0x6055b800`).
- **Rule 5 (load order `1,2,3,4,5,6,7,8,9`):** Any handler in Section 6 ext (`0x6121c000..0x6122c000`) MUST go through a **section gate** (`port/scripts/section_gate.py`) placed in a pool copied no later than Section 2 — i.e., **Section 2 tail or Section 1 tail** (never Section 7 tail).
- **Measured free space with ALL v0.5.0 features enabled** (`space_budget.py` + `gate_placement.py`, layout `v2`, `--film-entry full-ux` + `--xpan --movie-log --border --crash-log --video-rot --movie-rate --movie-still-fx --sharp-off --ir-swap --movie-4k-150`, 26 gates, 0 unsafe Sec 7 gates):

| Pool | Range | Size | Used | **Free** | Needed by `feature_exif_name` |
|---|---|---:|---:|---:|---:|
| **Sec 1 tail** (early gate pool) | `0x60210078..0x60210800` | 1,928 B | 851 B | **1,077 B** | **26 B** (1 section gate, auto-placed) |
| Sec 2 tail (early gate pool) | `0x6055b690..0x6055b800` | 368 B | 363 B | 5 B | 0 B (full; v2 spills to Sec 1 tail) |
| **Sec 6 ext v2 reloc window** (`helpers["reloc"]`) | `0x61225000..0x61227000` | 8,192 B | 6,038 B (to `0x61226796`) | **2,154 B** | **~220–260 B** (handler + `"Caduceus "` literal) |
| Sec 6 ext total | `0x6121c000..0x6122c000` | 65,536 B | 51,555 B | 13,981 B | included in reloc window above |

### Placement recommendation

1. **Code + string literal (`~230 B`):** Allocate via `helpers["reloc"]` (`0x61225000..0x61227000`, Sec 6 extension v2 relocation window, zero hardcoded addresses; require `feature_sec6_ext` + `feature_caduceus` like `feature_border`).
2. **Section gate (`26 B`):** Add one entry to `JMP_TEMPLATES` in `port/scripts/section_gate.py`:
   ```python
   0x60310CB4: ("cap_exif_setup copyright getter -> ex_get",
                "call 0x6005e96f,[d2,d3],12",
                "call 0x6005e96f,[d2,d3],12\n jmp 0x60310cbb"),
   ```
   `section_gate.py` places the 26 B gate automatically in the Sec 1 tail (`0x602103d2..`, 1,077 B free → 1,051 B free after), verified safe in both `1..9` and `1,7,2..` load orders.

---

## 6. Reference Assembly Outline (`port/patches/feature_exif_name/exif_name.s`)

```asm
/* Hook at 0x60310cb4 (replaces 7 B `call 0x6005e96f,[d2,d3],12` with `jmp ex_get; nop; nop`).
 * On entry: sp is 0x6030fc2f's frame, so (8,sp) == cap; d0=0x5ef1, d1=0, a0=0.
 * Preserves d2, d3, a2, a3, sp. No `clr aN`, no mul/div/setlb, no absolute stores. */
ex_get:
    mov   (8,sp),a0                       /* a0 = cap */
    call  ex_fill,[d2,d3,a2,a3],24        /* (0,sp) ret + (4,sp) cap + saved regs */
    mov   0x5ef1,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12     /* stock copyright-enable getter -> d0 */
    jmp   E140_EXIF_RESUME                /* 0x60310cbb */

/* ex_fill(a0 = cap): writes ImageDescription (cap+1448, 32 B) and UserComment (cap+1668, 117 B) */
ex_fill:
    cmp   0,a0
    beq   ex_ret
    mov   a0,d2                           /* d2 = cap */
    /* Cross-check cap+24045 == live prop 0x9481 (protects playback JPEG edit / ART BKT) */
    mov   E140_PROP_PICMODE_KEY,d0
    clr   d1
    mov   0,a0
    call  E140_PROP_GETTER,[d2,d3],12
    mov   d2,a0
    movbu (24045,a0),d1
    cmp   d1,d0
    bne   ex_ret
    /* Resolve active ART or Color Creator look */
    call  E140_RESOLVE_LOOK,[d2,d3,a2,a3],32
    cmp   0,a0
    beq   ex_ret
    /* name_ptr = (P_LOOKS_PTR, P) + 112 + (idx << 6) */
    mov   (8,a0),a2                       /* a2 = looks_ptr */
    asl   6,d0
    add   112,d0
    add   d0,a2                           /* a2 = look name (16 B NUL-term ASCII) */
    movbu (a2),d0
    cmp   0,d0
    beq   ex_ret                          /* empty name -> stock */
    /* 1. ImageDescription: cap+1448..1479 (32 B, NUL-filled) */
    mov   d2,a0
    add   1448,a0
    mov   a2,a1
    mov   15,d3                           /* max 15 chars from LOOKS.BIN name */
    call  ex_cp,[],4
    mov   d2,d1
    add   1480,d1
    clr   d0
    call  ex_fl,[],4
    /* 2. UserComment: keep cap+1660..1667 (8 zeros); cap+1668..1784 = "Caduceus <name>" + spaces */
    mov   d2,a0
    add   1668,a0
    mov   ex_uc,a1
    mov   9,d3
    call  ex_cp,[],4
    mov   a2,a1
    mov   15,d3
    call  ex_cp,[],4
    mov   d2,d1
    add   1785,d1
    mov   32,d0
    call  ex_fl,[],4
ex_ret:
    ret   [d2,d3,a2,a3],24

/* ex_cp: copy up to d3 printable ASCII bytes (0x20..0x7e) from a1 to a0 (stop at NUL) */
/* ex_fl: fill [a0, d1) with byte d0 */
/* ex_uc: .asciz "Caduceus " */
```

---

## 7. Implementation & Verification Checklist

1. **Module:** `port/patches/feature_exif_name/` (`exif_name.s` + `patch.py`) allocated via `helpers["reloc"]` (requires `feature_sec6_ext` and `feature_caduceus`). Verify stock bytes at `0x60310cb4` (`ddbbdcd4ffc00c`), context before/after, tag table entries `0x604dc780` (`0x010E`, 2, 32, `0x5a8`) and `0x604dc96c` (`0x9286`, 7, 125, `0x67c`), and `0x6030f68e` (`248406`).
2. **Section gate:** Add `0x60310CB4` to `JMP_TEMPLATES` in `port/scripts/section_gate.py`, run `test_section_gate.py` and `gate_placement.py --layout v2` with all flags enabled.
3. **Wire into `build_em10iv.py`:** Include by default in `full-ux` / `full-art` (or opt-in flag if desired; needs only 26 B Sec 1 tail + ~230 B reloc window).
4. **Emulator tests (`om-emu`, `emulator-only`):**
   - Call `0x6030fc2f` (or full capture trigger) with `LOOKS.BIN` loaded:
     - Active ART look (e.g. Pop Art I = slot 0, Grainy Film II = slot 7) → `cap+1448` == `"<name>\0..."` (32 B), `cap+1660..1667` == 8 NULs, `cap+1668..1784` == `"Caduceus <name>   ..."` (117 B).
     - Active Color Creator look (`0x9481 == 9`, Hue `0xe8f1 = k < n`) → same EXIF strings populated.
     - Unassigned ART slot / Natural mode (`0x9481 == 2`) / no `LOOKS.BIN` / mismatched `cap+24045 != 0x9481` → `cap+1448` stays all NULs, `cap+1668` stays all spaces.
     - Verify copyright-enable (`0x5ef1 == 1`) still writes Artist (`cap+1384`) and Copyright (`cap+1554`) intact.
5. **Camera verification (`phase4_hardware.md`):** Shoot JPEG + RAW+JPEG in ART mode (assigned look + unassigned ART slot), Color Creator mode, and Natural mode; inspect `ImageDescription` and `UserComment` in both `.JPG` and `.ORF` via `exiftool`.
