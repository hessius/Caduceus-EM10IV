# Hybrid shutter research: mechanical to electronic above 1/4000 s (#123, v0.5.0 spike)

E140 v1.1 only. Research spike: no patch module, no recipe. Labels: `camera-tested` /
`emulator-only` / `analysis/guess`. **Nothing here is camera-tested.**

Tv units: APEX x 256 (`3072` = 1/4000, `3328` = 1/8000, `3584` = 1/16000, `2133` = 1/320, `2048` = 1/250),
the same scale as sid 1147 (`tier0_lowest_ss.md` §3).

**Verdict: NEEDS-CAMERA-PROBE.** Both decision points exist, are recomputed for every capture and do not
touch persisted settings. One is a single function on the AE side and the other a single call on the
release side. The design is small (about 120 B of code plus two gated sites), but om-emu does not run the
still-release preparation, so the one risky step can only be tested on a camera: forcing the electronic
readout (`rs_flg = 1`) outside silent mode.

---

## 1. Where Tv is limited and what selects 1/4000 or 1/16000

### 1.1 AE Tv ceiling: `ae_tv_max` `0x6040af8d..0x6040aff6` (Sec 2)

`analysis/guess` from disassembly; return values `emulator-only` (§1.4).

```
6040af8d  mov a0,a2 ; call 0x6040aea1        ; "forced mech" test: mode in {3,4,5,6,76,77,89,90} && rec+61 == 1
6040af93  mov 3072,d2 ; beq 0x6040aff1       ; -> 1/4000
6040af9b  movbu (2,a2),d2 ...                 ; hashed switch on exposure mode (rec+2), table 0x6053fc9c
          ; listed modes 3,4,5,6, 76,77, 89,90, 206, 215 -> 0x6040afd7; every other mode -> 0x6040afe6 with d1 = 0
6040afd7  movbu (62,a2),d0 ; cmp 1 ; bne afe6 ; movbu (61,a2),d0 ; cmp d1(=0) ; bne afe6 ; mov 1,d1
6040afe6  mov 3584,d2 ; extbu d1 ; cmp 1,d1 ; beq aff1
6040afee  mov 3072,d2
6040aff1  mov d2,d0 ; exth d0 ; ret [d2,a2],12
```

So the ceiling is **1/16000 only when AE record `+62` == 1 and `+61` == 0 in a listed mode. Every other
case gets 1/4000.** Callers: `0x6040929a` (program/AE line, with Tv-min `0x6040af0c`) and `0x604095cf`
(`clamp(user Tv, Tvmin, Tvmax)` through `0x6042d1c6`, the S/M path).

Exposure mode `rec+2` comes from `0x6020d875` (key `0xc011`, **sid 24**). P = **3** (`emulator-only`:
`setting:24` = 3 on the default P screen). A/S/M = 4/5/6 (`analysis/guess`: validator order
`[3, 4, 5, 6, ...]`).

### 1.2 AE record fields (`analysis/guess`)

The AE snapshot builder (`0x60433d17..`, the same builder as `feature_min_ss`) fills a 76-B record
and copies it to `0x6229f0dc`. The AE functions get a stack copy.

| Field | Source | Meaning |
|---|---|---|
| `+2` | `0x6020d875` (sid 24) | exposure mode |
| `+16` | `min(0x604360d8(...), +18)` at `0x60433eda` | flash X-sync ceiling (see §4.1) |
| `+18` | key `0x94ba` | user flash X-sync setting |
| `+61` | key `0xf0c1` (**sid 758**) at `0x6043429d` | electronic-but-capped flag. OM-5 calls sid 758 "High Res". E140 value 0 (`emulator-only`) |
| `+62` | `0x6043609d` at `0x60433e21` | **electronic shutter**: `key 0xf101 == 1 \|\| key 0xf0c1 == 1` |

`0x6043609d`, the AE-side "silent" getter (`emulator-only` return values):
```
6043609d  mov 0xf101,d0 ; mov (0x6229f4b0),a0 ; call prop_getter     ; sid 764
604360b2  mov 0xf0c1,d0 ; mov (0x6229f53c),a0 ; call prop_getter     ; sid 758
604360c6  d0 = (764 == 1) || (758 == 1)
```

### 1.3 Release-side shutter selection (`analysis/guess`)

The shooting-state block `S = 0x6223d2dc`. Field names come from the firmware's own debug dump at
`0x602b67f0..0x602b6990`, labels `0x6043bb7b..`:

| Address | Label | Writer |
|---|---|---|
| `0x6223daaa` (`S+1998`) | `shutter_mode` | `0x602b3842` |
| `0x6223d972` | `rs_flg` (electronic / rolling readout) | `0x602ac1c9` |
| `0x6223d970` | `efs_flg` (electronic first curtain) | `0x602ac1b5` |
| `0x6223d95e` | `fpn_flg` (dark-frame NR) | `0x602ac146` |
| `0x6223d97d` | `continue_mode` | `0x602ab739` (message copy), `0x602b103e` |
| `0x6223d986` | TEXP `stb_onoff` | — |

**`shutter_mode`** is set by the release request handler `0x602b3764` (request types 11/18):
```
602b37ee  movhu (1664,a0),d0 ; cmp 2 ; beq -> 0           ; d95c == 2 (special request) -> 0
602b37f6  (1679)==1 || (2300)==1 || (2301)==1 -> 2         ; request flag 0x2000 / other forced-silent sources
602b380f  mov 0xf101,d0 ; call prop_getter ; ==1 -> 2      ; sid 764 = silent drive
602b3827  mov 0x99e1,d0 ; call prop_getter ; ==1 -> 1      ; sid 166 = anti-shock / EFC
602b383f  else 0
602b3842  movbu d0,(1998,a0)                               ; shutter_mode: 0 mech, 1 anti-shock/EFC, 2 silent
```

**`rs_flg`** is decided per capture in the release preparation `0x602ac09c..` (callers `0x602ac02e`,
`0x602ac8c2`):
```
602ac188  efs_flg = shutter_mode==1 && Tv not bulb/time (-32768/-32767) && d97b != 1 && Tv <= 2133 (1/320)
          (or d96a != 0 && flags & 0x10)
602ac1bb  mov (a1),d0              ; d0 = flags = (72, *(0x6223d2d4))
602ac1bc  mov 0x6223d2dc,a0
602ac1c2  call 0x602b6200,[],8     ; dd 3e a0 00 00 00 08   <-- rs decider (H2 site)
602ac1c9  movbu d0,(0x6223d972)    ; rs_flg
...
602ac22c  build {stb_onoff=(d986), shutter_type=(rs_flg==1), speed=(d980)} ; call 0x6042de77 (TEXP set_continue_take)
```
`0x602b6200` (`retf [],8`, changes only d0) returns 1 if
`(S+1678 != 0 && flags & 0x20) || continue_mode == 4 || (shutter_mode == 2 && fpn_flg != 1)`, else 0.

TEXP (`0x6042de77`, log `[TEXP]set_continue_take >> stb_onoff=,shutter_type=,...`) copies the 6-B
struct to `0x6229f128` (`+1` = `shutter_type` = `rs_flg`). The AE builder also reads it
(`0x60433257`). Separately, a mechanism debug command (`0x6140c4cd`) lists `[sht_type] 0:EFS, 1:MECHA`.
That enum belongs to the low-level driver, not to `rs_flg`.

**Drive setting.** Neither path reads a "drive mode" sid directly. Both read derived per-mode flags:
**sid 764** (key `0xf101`, no validator record, fresh NVRAM 0) = silent, and **sid 166** (key `0x99e1`,
fresh NVRAM 1) = anti-shock/EFC. `0x602fe645` picks the self-timer/start delay: sid 166 ⇒ **sid 63**
(anti-shock delay), sid 764 ⇒ **sid 767** (silent delay, ms list `[0,125,…,30000]`). The persisted drive sid
that sets 764/166 is **not resolved**. sid 25 (key `0xc021`, struct type) is a lead. om-emu cannot open the
drive menu (it stays in `ID_ST_ANIMATION`).

### 1.4 Emulator confirmation (`emulator-only`)

Script approach (scratch, not committed): stock E140 in P, trace `0x6040aff1`, S1/S2.
- Fresh NVRAM: sid 764 = 0, sid 166 = 1, sid 758 = 0, sid 24 = 3. `0x6043609d` → 0. `ae_tv_max` returns
  **`0x0c00`** (348 hits per S1/S2 cycle; the LV AE loop calls it continuously; entered via the
  `0x6040afd7` listed-mode path).
- Writing 1 to the key `0xf101` data byte (prop registry `0xa26ffa88 + (key>>4)*8` → data `0x6250cb99`):
  `setting:764` = 1, `0x6043609d` → 1, `ae_tv_max` returns **`0x0e00`**.
- The release path (`0x602b3764`, `0x602ac09c`, `0x6042de77`) had **zero hits** in om-emu captures, and the
  emulator's EXIF is a stand-in (`ExposureTime 0/100`, no MakerNote). Release-side behaviour is therefore
  camera-only.

---

## 2. Per-capture override without writing the drive setting

**Yes (`analysis/guess`).** Both decisions are recomputed and never write a setting:

- **AE ceiling:** `ae_tv_max` is a pure function of the AE record. Overriding its return in P/A raises the
  program-line ceiling without touching `+62`, so the flash path (§4.1) and every other `+62` reader stay
  stock.
- **Shutter type:** `rs_flg` is a RAM byte that `0x602ac1c9` writes once per capture preparation. Everything
  downstream reads it (`0x602ac69c`, `0x602ac6d6`, `0x602aca6b`, `0x602ada3d`, `0x602adb0d`, `0x602adb6e`,
  `0x602adcd5`, `0x602b6371`, the TEXP struct and the metadata code at `0x602ad599`). Stock already
  produces `rs_flg = 1` with `shutter_mode != 2` (`continue_mode == 4`, or `S+1678 && flags & 0x20`), so
  "electronic readout without silent mode" is a combination stock code reaches. That is encouraging,
  not proof.
- The prop writes `0x602b3842` (`shutter_mode`) and the drive sids are not needed. Writing sid 764
  would change the drive icon, persist, and also select the silent-only behaviours (sound, flash, NR sid 766),
  so it is rejected.

---

## 3. EXIF / MakerNote (`analysis/guess`)

- **Tv / ExposureTime:** the capture-info block `0x6223dc38..` copies the capture Tv into `0x6223dc3a`
  from `(6, (60, *(0x6223d2d4)))` (`0x602ad509`). That is the same Tv the release prep compares
  (`0x602ac119`). An AE-chosen 1/8000 should be recorded as is. Nothing extra to patch.
- **Shutter type:** `0x602ad573..0x602ad5b6` computes a metadata shutter code into `0x6223dc48`:
  `3` (d96b/d96e special), `6` (d974), `5` (d973), **`1` = `efs_flg`**, **`2` = `rs_flg`**,
  **`4` = `shutter_mode == 1` without EFC**, `0` = mechanical. It reads `rs_flg` after the H2 decision
  (`0x602ad4f9` is called from `0x602ac62d`, later in the same prep), so an override at H2 is recorded
  as "electronic" automatically.
- MakerNote CameraSettings template `0x604ddd10`: `{u16 tag, u16 type, u32 bytes, u32 offset}`.
  **DriveMode `0x0600`, SHORT, 10 B (5 values) at buffer `+3704`**, PanoramaMode `0x0601` `+3714`. The
  writer that maps `dc48` into DriveMode was **not traced**. The OM-3 port observed a plain Single tagged
  "Anti-shock" (that is `efs` = code 1), consistent with this encoding.
- **To confirm on camera:** exiftool `-Olympus:DriveMode -ExposureTime` on the probe shots (§7).

---

## 4. Interactions

### 4.1 Flash (`analysis/guess`)
- The flash AE clamp `0x6040ad81` (via `0x603fff99`, called from `0x6012ee09` / `0x6012f138`): with flash
  active the ceiling is `min(X-sync, key 0x94ba)`. `X-sync = 0x601742d1 → 0x6016556a`: `2048` (1/250),
  `1962` / `1920` / `1877` for flash types, and **`1109` (~1/20) when the silent flag is set**. Without
  flash it uses the same `3584`/`3072` choice on the silent byte.
- So the hybrid must **not** set AE `+62` (that would drop X-sync to 1/20). H1 only changes the
  non-flash ceiling. A flash-clamped Tv never exceeds 3072, so H2 (Tv > 3072) cannot fire with flash.
  H2 also checks `stb_onoff` (`0x6223d986`) == 0 as a second guard.

### 4.2 Continuous drive
- `continue_mode` (`0x6223d97d`): 0 = single. 1/2 = sequential (`0x602ac290`). 3/4/5 are special
  (`4` forces `rs_flg`; `5` → speed 600). `continue_take_speed` (`0x6223d980`) is computed at
  `0x602abbb1` from `continue_mode` and `shutter_mode == 2`. **v1 restricts the hybrid to
  `continue_mode == 0`**: a burst must not mix readout types or speeds.

### 4.3 AF / rolling shutter / banding (`analysis/guess`)
- No AF code is touched: AF runs at S1 and the readout choice happens at capture prep.
  Electronic readout brings rolling-shutter skew and flicker banding (LED/fluorescent). Above
  1/4000 in daylight (the trigger condition) banding is unlikely. Skew on fast motion is inherent.

### 4.4 S / M modes
- H1 only acts for exposure mode 3/4 (P/A). In S/M the `0x604095cf` clamp still gets 3072 and the dial
  list is unchanged. H2 only fires above 3072, which in S/M is reachable only in silent mode, where
  `rs_flg` is already 1. **S/M stay stock.**

### 4.5 Anti-shock / EFC / NR
- `shutter_mode == 1` (sid 166) only enables EFC at ≤ 1/320 (`efs_flg`). Above 1/4000 it is irrelevant,
  so H2 allows `shutter_mode` 0 or 1.
- Stock silent mode refuses `rs` when `fpn_flg` (dark-frame NR) is set. H2 mirrors that. NR Auto
  (sid 35 = `[0, 1, 16]`, 16 = Auto; silent uses sid 766 `[0, 16]`) uses sensor temperature
  `0x60066d12` ≥ 40 and slow Tv (`0x602b610c`), so it is never set at > 1/4000 unless NR = On.

### 4.6 Leads for #43 (AP bracketing drive / anti-shock lockout), `analysis/guess`
- `isBracketOnInSilentSeq` (str `0x60b38c6d`, used at `0x60961ec1`): GUI predicate over sids 24 (mode),
  405, 90, 146, 216 (`0x60961e60..`). Likely the bracketing-vs-silent-sequence lockout.
- "Silent H/L" sequencer string `0x60b324dd` (used at `0x6092e25d`). The OM-5 port documents the same gate
  (`0x6093536a` on OM-5: sid 764 with 1158 and 1493).
- Anti-shock/silent delay selection `0x602fe645` (sids 166/63, 764/767).

---

## 5. Proposed hook design (not built)

Both sites are in **Sec 2**. Code goes in the **extended Sec 6** (`feature_sec6_ext`) behind
`section_gate.py` gates (Sec 6 loads after Sec 2). Each gate goes in the existing Sec 1/2/7 gate area,
the way `sharp_off` gates its Sec 2 site `0x602b6f86`. Proposed reservation: **`0x6122b600..0x6122b700`**
(256 B). Check it against `module_layout.py --check` before allocating.

### H1: AE ceiling for P/A, site `0x6040afe6` (11 B `2e000e 15 a501 c805 2e000c`)
- Replace with `jmp hyb_tvmax` (5 B) + 6 B padding. `0x6040afe6` is a branch target (`afa1`, `afa7`,
  `afc2`, `afdc`, `afe2`). Branches land on the new `jmp`. Nothing branches into `afe9..aff0`.
  `0x6040aff1` stays intact (target of `af99`, `afec`).
- State at entry: `d1` = stock "silent && !+61" (0/1), `a2` = AE record, the frame of
  `ret [d2,a2],12` (`d2` is saved by the frame, so it is free).
```
hyb_tvmax:  extbu d1 ; cmp 1,d1 ; beq e00            ; stock silent -> 1/16000
            [feature enabled?] ; beq c00
            movbu (61,a2),d0 ; cmp 0,d0 ; bne c00   ; keep the sid-758 cap
            movbu (2,a2),d0 ; cmp 3,d0 ; beq e00 ; cmp 4,d0 ; beq e00   ; P / A only
c00:        mov 3072,d2 ; jmp 0x6040aff1
e00:        mov 3584,d2 ; jmp 0x6040aff1
```
  Clobbers d0/d1 (d0 is overwritten at `aff1`, d1 is scratch at a `ret`). About 40 B.
  The gate's stock text is the 11 displaced bytes plus `jmp 0x6040aff1`.

### H2: per-capture electronic readout, site `0x602ac1c2` (7 B `dd 3e a0 00 00 00 08`)
- Retarget the call (same 7-B encoding) to the gate, `call gate,[],8`. Gate not loaded → `jmp 0x602b6200`
  (stock callee, `retf` returns to `0x602ac1c9` through MDR). Loaded → `jmp hyb_rs`.
```
hyb_rs:     call 0x602b6200,[],8               ; stock decision (a0 = 0x6223d2dc, d0 = flags kept)
            cmp 0,d0 ; bne out                 ; already electronic
            [feature enabled?] ; beq out
            movbu (0x6223daaa),d1 ; cmp 2,d1 ; beq out    ; shutter_mode 0/1 only
            movbu (0x6223d97d),d1 ; cmp 0,d1 ; bne out    ; single frame only
            movbu (0x6223d986),d1 ; cmp 0,d1 ; bne out    ; strobe off
            movhu (0x6223d95e),d1 ; cmp 0,d1 ; bne out    ; no dark-frame NR
            mov (0x6223d2d4),a0 ; mov (60,a0),a0 ; movhu (6,a0),d1 ; exth d1
            cmp 3072,d1 ; ble out              ; Tv > 1/4000 (bulb codes are negative)
            mov 1,d0
out:        mov 0x6223d2dc,a0 ; ret [],8        ; MDR was clobbered: ret, not retf
```
  The return address sits above the 8-B frame, and `0x602b6200` writes only its own locals. Live after
  the site: d0 is the result. a0 and d1 are reloaded at `0x602ac1cf` / `0x602ac1db`. d2/d3/a2/a3 are
  untouched. a1 is not used. About 80 B.

### Enable flag
- Diagnostic builds: compile-time on. Release: needs a user toggle (a Custom Menu row like
  `feature_min_ss`, or an SD config flag). **Feature off ⇒ both hooks return exactly the stock values.**

Space: about 120 B of code + 2 gates (about 40 B) + 1 flag byte. That is well inside the Sec 6 extension.
Sec 1 (12 B slack) and the Sec 2/7 tails (used by halation_cpu/base_curve) cannot host the code itself.

---

## 6. Risks

1. **`rs_flg = 1` outside silent mode may not be a complete electronic capture** (`analysis/guess`).
   `shutter_mode == 2` (set at request time `0x602b3764`, before prep) may also prepare the sensor or LV
   readout, the shutter sound and the continue speed. If the S-CPU / mechanism still runs the curtains on
   `shutter_type = 1`, possible results are a hang, a black frame or a double exposure. This is the
   reason for the camera probe. Fallback design: H2 also sets `shutter_mode = 2` for that capture (wider
   side effects: silent sound/flash rules), or move H2 to `0x602b3842`.
2. **H1 without H2 working = overexposure or error:** the AE would ask the mechanical shutter for
   > 1/4000. Never ship H1 without a camera-proven H2.
3. AE ceiling readers not traced: other code may still cap the program line at 1/4000 (e.g. the special
   Tv-code path `0x604091fc` clamps at 3328 = 1/8000 for code `-24832`, flash/special). That could show
   up as the hybrid topping out early. It is a quality issue, not a safety one.
4. Live view / exposure simulation will now show 1/5000..1/16000 in P/A (intended). Program shift range
   changes.
5. Rolling-shutter skew and banding on electronic frames (inherent; same as stock silent).
6. om-emu cannot exercise the release path (no hits), so all release-side claims stay `analysis/guess`
   until the camera report.

---

## 7. Smallest next experiment (camera probe)

**`v0.5.0-probe-rs`: H2 only, no AE change.** Condition: M mode, single frame, no flash,
Tv == 3072 exactly (user dials 1/4000 in M) → force `rs_flg = 1`. Every other Tv/mode is stock. AE is
unchanged, so the worst case is limited to deliberate 1/4000 M shots.

Tester steps (with the pre-flight in AGENTS.md):
1. M, 1/4000, f/8, base ISO, single, flash down: 3 shots. Listen: mechanical click or not? Does live view
   resume normally?
2. Same at 1/3200 (control, must be mechanical).
3. Same in silent single (♥) at 1/4000 (reference electronic).
4. Report exiftool `-DriveMode -ExposureTime -ShutterSpeedValue` for all three, and whether frame 1 looks
   like frame 3 (exposure, no banding or partial frame).

**Pass** (1 ≡ 3, DriveMode "Electronic shutter", no click, no hang) → build H1+H2 for P/A
(`v0.5.x-test-hybrid`). **Fail/hang** → retry with H2 also setting `shutter_mode = 2` for that capture.

### Built: `feature_rs_probe` (`--rs-probe`, v0.5.0-probe-rs)

H2 as a diagnostic module: code `0x6122bc40` (106 B, Sec 6 ext window `0x6122bc40..0x6122c000`), site
`0x602ac1c2` replaced by `jmp` gate + `cbcb`, section gate 26 B (lands in the Sec 7 tail in the probe build).
Condition: stock decision 0 AND sid 24 == 6 (M; `emulator-only` mode-dial mapping P/A/S/M/iAuto = 3/4/5/6/7)
AND Tv == 3072 AND `continue_mode` 0 AND `stb_onoff` 0 AND `shutter_mode` != 2 AND `fpn_flg` 0 → 1.
It does **not** fit on the full v0.5.0 stack (`--xpan --movie-log` + Tier 1 flags): no gate pool space left.
`verify_rs_probe_emu.mjs` (`emulator-only`) drives the site with poked state: the stock decider returns 1 for
silent / `continue_mode` 4 / `d96a`+flags 0x20 and 0 for mechanical and silent+fpn (confirms §1.3), the probe
changes only M 1/4000 single (incl. anti-shock), and the closed gate is stock. Camera checklist:
`test_logs/phase4_hardware.md` §24.

## 8. Key addresses

| What | Address | Label |
|---|---|---|
| AE Tv ceiling `ae_tv_max` | `0x6040af8d` (choice `0x6040afe6`, ret `0x6040aff1`) | values `emulator-only`, rest `analysis/guess` |
| Forced-mech test | `0x6040aea1` | `analysis/guess` |
| AE silent getter (sid 764 / 758) | `0x6043609d` | `emulator-only` |
| AE record (global copy) | `0x6229f0dc` (+2 mode, +61, +62) | `analysis/guess` |
| Flash Tv clamp / X-sync | `0x6040ad81` / `0x6016556a` | `analysis/guess` |
| `shutter_mode` writer | `0x602b3842` in `0x602b3764` | `analysis/guess` |
| rs decider / call site | `0x602b6200` / `0x602ac1c2` → `rs_flg` `0x6223d972` | `analysis/guess` |
| TEXP set_continue_take | `0x6042de77` (caller `0x602ac24d`), struct `0x6229f128` | `analysis/guess` |
| Metadata shutter code | `0x602ad573..0x602ad5b6` → `0x6223dc48` | `analysis/guess` |
| MakerNote DriveMode template | `0x604ddd10` (tag 0x0600, +3704) | `analysis/guess` |
| sids | 24 mode (P=3 `emulator-only`), 764 silent, 166 anti-shock, 758, 63/767 delays, 35/766 NR | `analysis/guess` except where noted |
