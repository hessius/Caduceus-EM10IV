# Caduceus Architecture for OM-D E-M10 Mark IV (`E140` v1.1)

> **Purpose:** Phase 2 architecture specification and **HUMAN GATE A** decision document (**Approved: Option A** — Color Creator Integration + Dormant `COLOR` Engine Pipeline).  
> **Credit (`AGENTS.md` Rule 9):** Based on Caduceus for the Olympus PEN E-P7 by `cakelesscoder` (`github.com/cakelesscoder/caduceus-ep7`), informed by `emudojo/caduceus` (E-M1 II), `androidfanman/caduceus-om3` (OM-3 Section-Tails-Only rule & debug logger), `tadejs/caduceus-om5`, and `flatpanda/om-emu`.  
> **Status:** Findings are labeled individually. The `v0.1.0` ART/Color Creator builds and the combined
> `--film-entry=both` functional pass are **`camera-tested`** (user reports); the full combined edge/stress
> gate and all unexecuted target designs remain **`analysis/guess`**.

---

## 1. UX Integration Options Comparison (**HUMAN GATE A**)

Unlike the PEN E-P7 (`E142`) and OM-3 (`E147`), the OM-D E-M10 Mark IV (`E140`) does **not** have the dedicated front Color/Monochrome Profile switch or Profile 1–4 validator records (`sid 1645..1707` are absent in `E140`'s 1,214-entry validator table `@ 0x604ceed4`, `analysis/guess`). However, disassembly proves `E140` carries the full TruePic VIII dormant `COLOR` 12-sector HSL engine (`color_selector @ 0x603bd2ab` → `color_builder @ 0x603bd0c1`), 256×`u16` luminance tone LUT builder (`tone_lut_build @ 0x603bda3e`), highlight/shadow spline (`0x6035ddef`), and 3×3 CCM stage (`dev_stage1_ccm @ 0x603ba57e`), plus native `Picture Mode -> Color Creator`.

### Option A (**Recommended**): Color Creator Integration + Dormant `COLOR` Engine Pipeline
- **User Workflow:** Select `Picture Mode -> Color Creator` (`sid 111 = 21 / 0x15`), use Color Hue (`sid 617`, values `0..29` = up to 30 slots/steps) as the look slot selector, and Vividness (`sid 618`, values `0..7`) + native Highlight/Shadow (`sid 383/384`) as intensity/contrast trim — closely matching `emudojo/caduceus` on E-M1 II while driving `E140`'s `color_selector_hook @ 0x603bd332`, `tone_lut_build @ 0x603bda3e`, and `dev_stage1_ccm @ 0x603ba57e`.
- **Pros:**
  1. Leaves all standard Picture Modes (`i-Enhance`, `Vivid`, `Natural`, `Muted`, `Portrait`, `Monochrome`, `Custom`, `e-Portrait`) and all `ART` Filters **100% stock**.
  2. Uses native camera UI widgets (`Color Creator` controller `0x6116a324`, view `0x6116a84c` with children `0x0269`/`0x026a`) — no fragile custom GUI dialog allocation required for MVP.
  3. Up to 30 distinct look slots (`Hue 0..29`) addressable with a single dial rotation inside Color Creator, or silent stock Color Creator fallback if `LOOKS.BIN` is missing (`AGENTS.md` Rule 8).
- **Cons / Emulator Note (`emulator-only`):**
  - In `om-emu` on `E140`, selecting `Color Creator` in `Shooting Menu 1 -> Picture Mode` (`sid 111 = 21`) and updating `SET:617=<idx>` / `SET:618=<val>` + S1/S2 shutter works cleanly, and pressing `OK` on LV displays the Color Creator icon in the Live Control strip (`lc_cc.png`). However, `om-emu` currently stalls inside `SS_MENU_LV/ID_ST_ANIMATION` after pressing `OK` on LV (`E140` has no `SCP_CELL` wiring in `om-emu`), preventing scripted dial adjustment of the Color Creator wheel widget (`0x13a9`) inside the emulator. Phase 3 emulator tests can therefore drive `sid 111/617/618` via menu + `SET:` while real-hardware wheel responsiveness is deferred to Phase 4/5 verification.

### Option B: Dormant `COLOR` Engine Triggered via Custom / Picture Mode Slots (No Color Creator Wheel)
- **User Workflow:** Intercept one or more standard Picture Mode / Custom slots (`picmode_capture @ 0x602b761d` / `0x602b8f5a`) directly from `Shooting Menu -> Picture Mode` and load film looks without entering `Color Creator`.
- **Pros:** 100% menu-navigable inside `om-emu` (`menu -> Picture Mode` transitions work cleanly without `ID_ST_ANIMATION`); fewer UI dependencies.
- **Cons:** Clobbers existing stock Picture Modes (`Vivid`, `Muted`, etc.) and restricts quick look cycling to **1–4 slots** (instead of 30) via deep menu navigation rather than an on-screen wheel/dial.

### Option C: Art Filter Slot Override
- **User Workflow:** Hook selected `ART` Filter slots inside `color_builder_art @ 0x603bcbed` / `dev_stage_list @ 0x603be3c2`.
- **Pros:** Keeps both stock Picture Modes and stock `Color Creator` untouched.
- **Cons:** `ART` Filters invoke extra CPU/ISP filter passes (soft focus, frame effects, grain, reduced burst rate) and constrain Live View responsiveness.

**Recommendation:** Proceed with **Option A** as the primary MVP UX (matching proven E-M1 II architecture while keeping every stock Picture Mode untouched). Option A shares the exact same core `sd_loader` + `LOOKS.BIN` + `color_selector` / `tone_lut_build` backend as Option B, so switching or adding a Custom-slot trigger remains additive if needed later.

---

## 2. Shared Look Format & Control Panel Compatibility (`AGENTS.md` Rule 7)

To avoid fragmenting the Caduceus ecosystem:
- **On-SD Look Bundle (`C:\EM10MOD\LOOKS.BIN`):** Uses the canonical upstream `EP7B` v3/v4 binary container specified in `refs/caduceus-ep7/docs/LOOK_FORMAT_V4.md` (header magic, version, count, per-look 12-sector HSL Hue/Sat/Light tables, 256-entry `u16` luminance tone curve / ends, optional 3×3 CCM / monochrome tint / WB shift, and trailer CRC/bounds checks).
- **Control Panel Integration (`refs/caduceus-ep7/webapp`):** Instead of forking the web panel, E-M10 Mark IV (`em10iv` / `E140`) is a camera profile + export target in upstream `webapp/src/cameras.ts` (ep7#96, E140 mono export ep7#111, both merged 2026-12) (`CONTROL_PANEL.md`), keeping `pk1_` look share codes 100% portable between E-P7, E-M1 II, OM-3, OM-5, and E-M10 IV. Unsupported body-specific fields (e.g., E-P7 Color/Mono front switch profile IDs vs. E-M10 IV Color Creator Hue index mapping) live strictly in the export target translation layer.

---

## 3. SD Loader, RAM Workspace & Section-Tail Allocation Budget

### 3.1 SD Loader State Machine (`feature_sd_loader`)
Modeled directly on `refs/caduceus-ep7/patches/sd_bundles_v2` & `sd_bundles_v3`:
- **Hook Site:** `appevent_s1_hook_site @ 0x602d70a1` (`call 0x602d71ce,[d2,d3,a2,a3],36` inside `0x100/0x101` release-notice gate, resume `0x602d70a6`).
- **Preconditions Checked Before SD I/O:**
  1. **`COPIED` Bitmask (`0xa272e474`):** Confirm Section 3 (`0x04`), Section 4 (`0x08`, FAT/FS), and target pipeline hook sections are copied before touching anything outside Section 3.
  2. **Task Isolation (`get_tid @ 0x600317ac`):** Confirm current TID matches `*(u16*)0x622ca680` (`HLS_TID`, `0x0092` in `om-emu`).
  3. **SD Mount State (`*(u32*)0x61fa9020`):** Require `0xf000` (`MOUNT OK` on SD type 4).
  4. **Once-Per-Boot / Remount Guard (`0x622ca682`):** `u16` state word in `OlyHfwEventManager + 174` padding (verified `0` writes in `om-emu`), avoiding repeated `fopen` calls on every S1 half-press.
- **Heap Allocation & Graceful Fallback (`AGENTS.md` Rule 8):**
  - Open `"C:\EM10MOD\LOOKS.BIN"` with `"rb"` (`fopen @ 0x60634d6b`), `fseek(..., 0, SEEK_END)` (`0x60634ff2`), `ftell` (`0x60634f88`), allocate via `malloc @ 0x60022782` (Pool 1 `<= 2,048 B` or Pool 2 `<= 16,384 B`), `fread` (`0x60634efa`), `fclose` (`0x60634d74`), store validated buffer pointer at verified untouched `.bss` word `0x61fa7678`.
  - Any open/read failure, bad magic, out-of-range size (`> 16384 B`), or bad checksum calls `free @ 0x600227b4`, clears `0x61fa7678 = 0`, marks loaded state failed, and silently executes 100% stock `0x602d71ce` behavior.

### 3.2 Section-Tail Allocation Map (`AGENTS.md` Rule 3 — **Zero Inter-Section Gap Bytes**)
Every single byte of injected code and static constants stays strictly inside **proven loaded section tails** (`port/docs/space_audit.md`) with **16-byte `0xFF` guard margins** at both ends of each allocation:

| Proven Section Tail | Range (4B-Aligned) | Usable Capacity | Planned Phase 3 Consumer(s) |
|---|---|---|---|
| **Section 3** (`bit 2`) | `0x605b18c0 .. 0x605b2000` | `1,856 B` | `feature_sd_loader` (copied in boot sequence `1,2,3,...` (corrected 2026-12-15)), path literals (`C:\EM10MOD\LOOKS.BIN`), parser/fallback stub |
| **Section 1** (`bit 0`) | `0x60210078 .. 0x60210800` | `1,928 B` | `feature_film_sims` (`color_selector_hook @ 0x603bd332`, `tone_lut_build` / `dev_stage1_ccm` hooks, active look resolver) |
| **Section 6** (`bit 5`) | `0x6121bd88 .. 0x6121c000` | `632 B` | `safety_step3_text` (`fw_viewer_draw` custom version label), `feature_debug_log` (`DEBUG.TXT -> CADLOG.TXT`) |
| **Section 7** (`bit 6`) | `0x61378c68 .. 0x61379000` | `920 B` | Color Creator UI / wheel label or slot lookup extension (Option A) |
| **Section 9** (`bit 8`) | `0x6143a1d4 .. 0x6143a800` | `1,580 B` | Optional look metadata / slot-name table & safety Step 4 config tests |
| **Section 2 / 5 / 4** | `368 B / 448 B / 64 B` | `880 B` | Small accessors (`Section 2`), media helpers (`Section 5`), trampolines (`Section 4`) |
| **9 Inter-Section Gaps** | `7,080,832 B` | **0 B (FORBIDDEN)** | **Enforced hard fail in `build_em10iv.py` if any patch touches a gap byte** |

> **#36 update (2026-12-04):** the production layout is now one shared `caduceus_core` in Section 1,
> `entry_color_wheel` in the Section 3 free tail after the loader (`0x605b1e40..0x605b1e84`), and
> `entry_art_mode` labels in Section 9. Measured `both` usage: sec1 1,860 B, sec3 1,412 B, sec9 1,176 B.
> See `port/docs/feature_expansion_audit.md` §8–9.

---

## 4. Opt-In On-Camera Debug Logger (`feature_debug_log`)

Modeled on `refs/caduceus-om3/debug-log/`:
- **Trigger:** Checks `"C:\EM10MOD\DEBUG.TXT"` (`fopen(..., "rb")`) inside `sd_hook` / boot event.
- **Behavior when absent:** Performs **zero** file creation, **zero** SD writes, and incurs ~1 failed `fopen` per boot (`0` impact on shooting).
- **Behavior when present:** Appends compact ASCII trace records (`"C:\EM10MOD\CADLOG.TXT"`) logging section-load bitmask (`COPIED`), active Picture Mode / Hue / Vividness IDs, `LOOKS.BIN` status/bytes/magic, and `color_selector` / `tone_lut_build` dispatch counts, always closing the handle immediately to prevent card corruption on battery pull.

---

## 5. Modular Builder (`port/scripts/build_em10iv.py`) & Safety Caveats

### 5.1 Deterministic Composable Build Pipeline
1. **Input Integrity Check:** Reads `firmware/stock/OLY_E_140_1100_0000_0000.BIN`, verifies `size == 111017984` and `SHA-256 == 73b42ea5...`, refuses any mismatch.
2. **Decode / Re-encode (`oe_decode.py`):** Decodes component `0x100` (`base 0x60020020`), verifies `round_trip_identical == True` on untouched stock before applying edits.
3. **Composable Feature Modules (`port/patches/<module>/`):** Assembles `.s` sources via `mn10300-elf-as -am33-2` + `ld`/`objcopy`, verifies exact `stock_hex` expectations at every hook site (`fail-fast` on mismatch).
4. **Static Safety Audits (Hard Refusal on Violation):**
   - **Opcode Audit (`AGENTS.md` Rule 11):** Disassemble every assembled blob with `mn10300-elf-objdump -m am33-2` and **refuse `clr aN`** (`f9 68 bb`).
   - **Section-Tail Enforcement (`AGENTS.md` Rule 3):** Verify every written byte outside stock hook sites lies strictly inside one of the 8 proven `E140` section tails (`0` bytes in inter-section gaps, `0` bytes touching bootloader/updater/`OK + Power`).
5. **Outputs (`firmware/builds/`):** Emits emulator overlay `edits.json` first; only after `port/scripts/test_em10iv_emu.mjs` passes all automated regression checks does the flashable packager emit `firmware/builds/<target>/OLY_E_140_1100_0000_0000.BIN` + `SHA256SUMS.txt` + patch region manifest.

### 5.2 TruePic VIII / `E-PL9` SD-Updater & Hardware Caveats (`AGENTS.md` Rules 2 & 10)
- **`E-PL9` Port Lesson (`refs/caduceus-epl9/docs/EPL9_LOOK_HOOK.md`):** On TruePic VIII siblings, SD firmware updater mode uses its own minimal updater paths (`0x101`/`FIRMUP`) cleanly *unless* flash regions outside loaded section bounds or bootloader/updater tables are corrupted. Our patches **never** modify bootloader, reset vectors, `FIRMUP` handlers, or `OK + Power` emergency recovery.
- **Hardware Gate B & 5-Step Ladder:** Zero hardware flashing instructions will be issued until Phase 3 passes `om-emu` regression and **HUMAN GATE B** approves the audited `.BIN`, followed strictly by Steps 1–6 (stock v1.1 check → `OK+Power` restore test → Step 3 harmless `Body` version string → Step 4 harmless data table edit → Step 5 section-tail no-op cave test → Step 6 MVP Film Sims).

---

## 6. Modular Entry Points (`#36`)

The two film-simulation entry points now share one copy of the look pipeline:

| Layer | Responsibility | Placement |
|---|---|---|
| `caduceus_core` | `fs_hook`, `cc_sel`, `cc_hl`, `p_get`, `resolve_look`, v4 CCM + Tone LUT, shared tables | Section 1 `0x60210090..<0x602107e0` |
| `entry_art_mode` | ART key map (`effect_key_map`), LV-mono hook, ART slot resolver/table, 31-slot labels | Section 1 + Section 9 |
| `entry_color_wheel` | Color Creator Hue resolver + `cc_wb` WB-tint bypass | Section 3 `0x605b1e40..<0x605b1ff0` |

`resolve_look` reads the picture-mode property `0x9481` once: mode `9` dispatches to the Color Wheel
continuation in Section 3; ART raw modes `100..109`/`119..124` use the ART slot table in Section 1. The
same core installs `cc_sel`/`cc_hl`/`fs_hook` exactly once, so `both` has no competing hook owners.

Build selection:

```bash
python3 port/scripts/build_em10iv.py --film-entry=art-mode  --emit-edits /tmp/art.json
python3 port/scripts/build_em10iv.py --film-entry=color-wheel --emit-edits /tmp/cc.json
python3 port/scripts/build_em10iv.py --film-entry=both      --emit-edits /tmp/both.json
```

Layout validation is fail-closed:

- `port/config/modules.json` — module kind, dependencies, conflicts, sections, estimated bytes, hooks.
- `port/scripts/module_layout.py` — `SectionTailAllocator`, descriptor validation, hook ownership,
  per-section capacity, and selftests for overflow/overlap/conflict.
- `build_em10iv.py` refuses unknown modules, missing dependencies, conflicting modules, duplicate hook
  ownership, and any section that exceeds its proven tail.

The 3-way `om-emu` matrix is part of `port/scripts/test_em10iv_emu.mjs`: full ART verifier for `art-mode`,
full Color Creator matrix for `color-wheel`/`both`, plus the combined ART-hook verifier and a boot/S1/S2
smoke pass for all three.

**Status:** `both` has a user-reported `camera-tested` functional pass (2026-12-05); `art-mode` and
`color-wheel` are covered by the existing camera-tested ART and Color Creator builds. A full combined
edge/stress gate is still required before a release that includes `both`.
