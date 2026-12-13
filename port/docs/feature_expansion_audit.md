# Step 1 — Feature Expansion Audit (`E140`)

**Date:** 2026-12-04
**Target:** Olympus OM-D E-M10 Mark IV (`E140`), official firmware v1.1
**Baseline:** `main` after `v0.1.0` + docs PR #49
**Tracking:** [#35](https://github.com/hessius/Caduceus-EM10IV/issues/35) and its child issues
**Status labels:** `camera-tested`, `emulator-only`, `analysis/guess` (AGENTS.md Rule 12)

> This is the Step 1 audit required by `ROADMAP.md` §1.1–1.2. It records evidence and the
> implementation plan for the early-infrastructure work (#36); it does not add new camera claims.

---

## 1. Method

- Read the current port, `port/config/e140.json`, all patch modules, the release edits, and the
  existing test logs.
- Inspected the read-only `refs/` clones (`caduceus-ep7` at v0.36.1 `1bda928`, `caduceus-om3`,
  `caduceus-em1ii`, `om-emu`).
- Searched the local E140 v1.1 stock `0x100` code and `0x101` OSD resource with the repo's OE
  decoder/assembler. Any newly cited address is `analysis/guess` until re-verified at runtime.
- Ran a read-only git-history/legal scan across every local/remote branch and tag.
- Verified the baseline `om-emu` regression before changes: **ALL PHASE 3 TESTS PASSED**
  (`emulator-only`), deterministic build, 0 gap bytes, 0 `clr aN`.

The E140 settings validator is the 1,214 × 20 B table at `0x604ceed4` (sid at +0, value-list pointer at
+4, count at +12). The `0x101` OSD blob is multi-language; a string's presence is a lead, not a menu
proof.

---

## 2. Current baseline

| Area | State | Evidence |
|---|---|---|
| Phases 0–4 + safety ladder | `camera-tested` PASS | `port/docs/history/progress.md`, `port/docs/test_logs/phase4_hardware.md` |
| ART Filter UX | 31 slots, names/initials, camera-tested | #14, #21, #27 |
| Color Creator UX | 12-look and 31-look packs camera-tested; 32-look pack emulator-only | #22, #27 |
| Combined ART + Color Creator | **available** via `--film-entry=both` (`caduceus_both_full_ux`); releases ship both entry points | #36, #50 |
| `LOOKS.BIN` v3/v4 + Control Panel | HSL, v4 matrix, Blacks/Whites tone applied; auto-load + stock fallback | #13, #25 |
| Extended effects | split toning shipped + `camera-tested` 2026-12-09; grain/halation/base-curve/LCD fix shipped + `camera-tested`; 4-slider on-camera split UI `camera-tested`; Bloom/Clarity stills `camera-tested` (#99), on-camera Glow row + live-view Bloom `camera-tested` 2026-12-13 (#113, v0.3.0) | §4 |
| Tier 0 | `Lowest S/S`, shading/sharpness off, XPan/21:9 missing | §5 |
| Tier 1 | photography/video unlocks missing | §6 |
| Tier 2 | all six not started | §7 |

---

## 3. Upstream parity and installer UX

Local `refs/caduceus-ep7` is **v0.36.1, commit `1bda928`** ("Release v0.36.1 (beta)"). No network fetch was
run, so newer upstream work is unknown.

| Upstream item | Reference | E140 state |
|---|---|---|
| Split toning (v0.32) | `CHANGELOG.md:99-107`, `docs/SPLIT_TONE.md` | ported (`feature_gamma` + `feature_art_ux`), `camera-tested` |
| Base curve per look + LOOKS v4 (v0.34) | `CHANGELOG.md:49-73` | ported (`feature_base_curve`), `camera-tested` |
| Colour mix 3×3 (v0.34) | `CHANGELOG.md:51` | ported (CCM) |
| Grain/halation/bloom/clarity | `CHANGELOG.md:6-20,80-98` | all four ported: grain + halation (`feature_grain`, `feature_halation`+`_cpu`) `camera-tested`; Bloom/Clarity via `feature_halation` (`effect_id` 1/3) `camera-tested` 2026-12-07 (stills); Glow row + LV Bloom `camera-tested` 2026-12-13 (#113) |
| LCD colour fix (v0.20) | `README.md:53`, `patches/lcd_tint/` | ported (`feature_lcd_tint`), `camera-tested` |
| 4K bitrate SF/F/N (v0.34) | `CHANGELOG.md:60` | fixed 4K 150 M ported as `feature_movie_bitrate` (`--movie-4k-150`, #39, `analysis/guess`); per-slot SF/F/N picker (upstream `movie_quality`) not ported |
| Crash record `CRASH.BIN` (v0.33) | `CHANGELOG.md:88-93` | not ported (only opt-in CADLOG) |

**Installer/launcher UX** (all absent locally):

- double-click Mac/Windows/Linux launchers with Python checks and Gatekeeper wording
  (`refs/caduceus-ep7/Build Caduceus (Mac).command`, `Build Caduceus (Windows).bat`,
  `build-caduceus-linux.sh`);
- OM-3 `xcode-select --install` fallback (`refs/caduceus-om3/Make SD card files (Mac).command`);
- firmware auto-fetch with `certifi`/`curl` fallbacks and `Downloads` reuse (`caduceus.py:294-330,392-444,607-611`);
- SHA-256 gate before patching and hashes for every output (`caduceus.py:63`, `docs/INSTALL.md:76-82`);
- restore generation and card copy that never overwrites `BUNDLES.BIN` (`caduceus.py:169,510-519,707-724`);
- opt-in `DEBUG.TXT` → `CADLOG.TXT` feedback workflow (`refs/caduceus-om3/docs/INSTALL.md:87-104`).

E140 already has restore generation and the logger; the launchers, auto-fetch, `BUILD_INFO.txt`, and
entry-point picker are part of #40.

---

## 4. Tier -1 — extended Caduceus effects

| Item | Class | Evidence |
|---|---|---|
| Core look pipeline parity | **PARTIAL (shared core)** | `feature_caduceus` now holds one shared HSL/CCM/Tone/curve engine used by both entries; legacy copies remain for the old standalone targets. |
| Split Toning | **ALREADY_PORTED (`camera-tested`)** | `feature_gamma` (per-channel 256×u16 bend, OM-3 `st_run` formula, `LOOKS.BIN` `ext[7]`/`ext[8]`) + `feature_art_ux` 4 on-camera sliders. Camera-tested 2026-12-09: LV + JPEG bend, RAW untouched, sliders read out + apply. |
| Base Curve & Blacks/Whites | **ALREADY_PORTED (`camera-tested`)** | Blacks/Whites applied; v4 `curve` 1..7 maps to E140 stock curves (`feature_base_curve`), verified by `verify_base_curve_emu.mjs` + camera-tested with the 7-curve pack. |
| Film Grain / Bloom / Clarity / Halation | **ALREADY_PORTED (stills `camera-tested`; #113 UI + LV `camera-tested` 2026-12-13)** | `feature_grain` + `feature_halation` + `feature_halation_cpu`. Bloom/Clarity have been consumed from `LOOKS.BIN` (`+28`/`+29`/`+47`) since #99 (stills `camera-tested` 2026-12-07, `125f900b…`); the earlier "not ported" entry was wrong. #113 adds the on-camera **Glow** row (page 412 / sid 890: Look / Off / Bloom / Bloom+ / Clarity), independent of and stacking with Halation, plus a live-view Bloom preview (stills LV `0x0030`, stock LV Soft Focus entry). Clarity stays stills-only (C12 can't show it). See `address_map.md` §2.10. |
| LCD Colour Fix | **ALREADY_PORTED (`camera-tested`)** | `feature_lcd_tint` edits the panel table at `0x60244746` (225 × 26 B) + three init G bytes, default ON in release builds; camera-tested: Monitor Adjust PASS, 0 neutral. |
| `BUNDLES.BIN` | **NOT_APPLICABLE (decided 2026-12-09)** | E140 stores look records in `LOOKS.BIN` v4 and on-camera look parameters in the camera's own setting records (sids), so upstream's per-slot `BUNDLES.BIN` persistence is not needed. SD layout remains `LOOKS.BIN`/`DEBUG.TXT`. |
| Control Panel format parity | **PARTIAL** | Look-record binary format round-trips (`make_looks_bin.py` ← Control Panel schema → `LOOKS.BIN` v4 → pipeline, incl. split/grain/curve/matrix); `pk1_` share codes are an upstream panel task (#25). |

Consequence: `BUNDLES.BIN` decision **made** (NOT_APPLICABLE — see above): split tone + look parameters persist
through `LOOKS.BIN` and the camera's own setting records. Per-slot Blacks/Whites/NR/sharp/vignette
overrides remain out of scope (not required by Tier -1 acceptance).

---

## 5. Tier 0 — inherited `caduceus-ep7` features

| Item | Class | E140 evidence / lead |
|---|---|---|
| Auto ISO `Lowest S/S` | **AE present; menu hidden** (`analysis/guess` + `emulator-only`) | AE builder at `0x60433f20` already does `sid1146 ? sid1147 : unset`; stock Custom D1 → ISO-Auto Set shows only Upper Limit/Default. Validator sid 1147 @ `0x604d3f24`; OSD string `0x101+0x5d33c4`. Menu render source still untraced. |
| `Shading Comp Off` | **NOT_APPLICABLE** (stock setting) | stock sid 61 validator `[0,1]` (record #299 @ `0x604d0630`), OSD string `0x101+0x5af706`; global Custom Menu setting. See `tier0_sharp_shading.md`. |
| `Sharpness Off` | **PARTIAL (`emulator-only`)** | `feature_sharp_off` / `--sharp-off` (2026-12-13): stills capture Sharpness → −5 while a look is active (gain helper `0x603b968f` index 0). On-camera per-slot row blocked (no free popup page / storage sid). See `tier0_sharp_shading.md`. |
| XPan 65:24 / 21:9 | **MISSING** (recon done) | sid 270 = `[1,3,2,4,9]` (record #440 @ `0x604cf134`); 98/150 upstream aspect edits signature-match E140; plan in `tier0_xpan_recon.md`. |

Tier 0 is small-data work, but the menu rows and per-look persistence need E140 tracing. It comes after
#36 in roadmap order.

---

## 6. Tier 1 — photography mods and video unlocks

| Item | Class | Evidence |
|---|---|---|
| Panasonic aperture ring | **MISSING** | no "Aperture Ring" string in E140 OSD; upstream is lens-request option-bit work; every address is a lead. |
| Hybrid shutter | **MISSING — no reference code** | grep of all `refs/` finds no design; new E140 drive/shutter sequencing RE, medium risk. |
| IR R↔B swap | **DONE — `feature_ir_swap` (`--ir-swap`), `emulator-only`** | "IR" in refs is a software Faux-IR look; suggestion: per-look 3×3 CCM through the mapped `ccm_pack`/v4 matrix path (`analysis/guess`). |
| True Log / Flat | **MISSING** | upstream movie `+925`, effect ids 2000/2001; E140 "Flat" strings are ambiguous; needs gamma-table trace. |
| 4K bitrate 150/100/60 | **PARTIAL — 4K 150 M fixed (`--movie-4k-150`), `analysis/guess`** | E140 validators match E-P7 shapes (sid 1442 `[2,1,6]`, 1438 `[2,1,4]`, 1439 `[5,1,2,3]`, 1441 `[24,25,30]`), but the feature also touches encoder rate tables. |
| Vertical video flag | **MISSING** | upstream hooks are leads; E140 "Vertical" strings are IS-only. |
| Clean HDMI | **MISSING — best-evidenced** | E140 sid 1276 validator `[1,2]` (record #1112 @ `0x604d45b4`), OSD "Record Mode — Outputs video only, with no info display" at `0x101+0x5d2302`. Track A unlock is plausible; HDMI RE has not started. |

---

## 7. Tier 2 quick recon

- **Button/Fn:** OSD has "Button Function" (3) and "Fn Lever" (8), no "Lens Fn"; E140 row table not located.
- **Auto-ISO floor / EXIF:** "ISO-Auto Set"/"ISO Step" strings; Artist/Copyright strings exist; EXIF stub is a lead.
- **AP bracketing lockout:** "Bracketing" 31, "Anti-Shock" 318, "Silent" 32 hits; AP list not located.
- **RAW Data Edit:** strong lead "RAW Data Edit / Rotate / Sel. Image / Erase" at `0x101+0x5b37c6`; no code check.
- **Live ND:** "Live ND"/"ND3"/"ND4" absent; "Multiple Exposure" present; stock multiple exposure already averages frames.
- **MySets:** OSD has "Custom Mode C1..C3" and a Turkish "MySets" help string; no E140 code trace.

---

## 8. Entry-point decoupling audit

Today both UX targets are separate builds:

- `--ux art_filter` = `safety_step3_text` + `feature_sd_loader` + `feature_art_filter` + `feature_art_thumbnails`
- `--ux color_creator` = `safety_step3_text` + `feature_sd_loader` + `feature_film_sims`

Both pipelines place code at `0x60210090` and install overlapping `cc_sel`/`cc_hl`/`fs_hook` hooks.
`build_modules(["feature_film_sims","feature_art_filter"])` fails with:

```
Overlapping edits: 0x60210090..0x602107c8 and 0x60210090..0x60210664
```

Measured duplicate code: `cc_sel` + sat loops 142 B, `cc_hl` + loops ~178 B, `p_get` 72 B,
`fs_apply` CCM/Tone 664 B (ART) / 820 B (CC), shared tables 74 B, `fs_hook` 21 B → **~1,148 B duplicated**
(`analysis/guess` ±64 B).

### Proposed split

| Layer | Contents | Placement |
|---|---|---|
| `caduceus_core` | `fs_hook`, `cc_sel`, `cc_hl`, `p_get`, `look_lookup`, CCM Stage B, Tone Stage C, shared tables | Section 1 |
| `entry_art_mode` | ART key map, LV-mono hook, ART resolver + table, 31-slot labels/initials | Section 1 + Section 9 |
| `entry_color_wheel` | CC resolver (`0x9481==9`, `0xe8f1<n`) + `cc_wb` WB-tint bypass | Section 3 free tail |

`resolve_look` reads `0x9481` once and dispatches to the selected entry continuation. The two entry points
never install competing hooks: `caduceus_core` owns `cc_sel`/`cc_hl`/`fs_hook`; `entry_color_wheel` owns
`cc_wb`; `entry_art_mode` owns `art_key_hook`/`lv_mono_hook` plus the label hooks.

### Implemented layout (`feat/36-modular-entry-points`)

| Mode | Section 1 | Section 3 | Section 9 |
|---|---:|---:|---:|
| `art-mode` | 1,848 B | 1,344 B (loader) | 1,176 B |
| `color-wheel` | 1,256 B | 1,344 + 68 B | — |
| `both` | 1,860 B | 1,344 + 68 B | 1,176 B |

Section 1 capacity is `0x60210090..0x602107e0` = **1,872 B**; `both` leaves **12 B** slack. This fits without
extending any `loaded_end`. The Color Wheel block was moved to the Section 3 free tail because Section 1
could not hold two full pipelines; Section 3 is within `jmp`/`call` range of Section 1.

---

## 9. Section-tail and RAM budget

Proven tails total **7,796 B**; guard margins in current patchers total **492 B**.

| Tail | cap | `v0.1.0` ART used/free | CC used/free | `mvp_art_filter` used/free |
|---|---:|---:|---:|---:|
| sec1 | 1,928 | 1,848 / 56 | 1,492 / 412 | 1,848 / 56 |
| sec2 | 368 | 0 / 368 | 0 / 368 | 0 / 368 |
| sec3 | 1,856 | 1,344 / 448 | 1,344 / 448 | 1,344 / 448 |
| sec4 | 64 | 0 / 64 | 0 / 64 | 0 / 64 |
| sec5 | 448 | 0 / 448 | 0 / 448 | 0 / 448 |
| sec6 | 632 | 38 / 218 | 38 / 218 | 38 / 218 |
| sec7 | 920 | 0 / 920 | 0 / 920 | 748 / 148 |
| sec9 | 1,580 | 1,176 / 376 | 0 / 1,552 | 1,176 / 376 |
| **Σ** | **7,796** | **4,406 / 2,898** | **2,874 / 4,430** | **5,154 / 2,126** |

- No-dedupe `both` demand in sec1 would be 3,340 B vs 1,872 B usable → **1,468 B over**.
- After dedupe + the CC block move, `both` fits with 12 B slack.
- RAM: the `P` block at `0x622ca682` (`E14P`) is shared; no new large buffer is required for #36.
  `P_APPLY_COUNT`/`P_HSL_COUNT` are shared by both entries; combined-mode CADLOG signatures need a fixture.

Allocator requirements captured in `port/config/modules.json` + `port/scripts/module_layout.py`:
dependencies, conflicts, sections, estimated bytes, hook ownership, per-section capacity, and fail-closed
overflow/overlap tests. Legacy modules still carry explicit bases; dynamic placement for all modules is a
follow-up within #36.

---

## 10. Git history and legal hygiene scan (read-only)

**No scrub needed.** The scan covered 47 commits, 10 local branches, 8 remotes, and tag `v0.1.0`.

| Check | Result |
|---|---|
| `.BIN/.bin/.rom/.dump/.elf/.img/.ORF/.jpg` paths in history | **0** |
| `refs/`, `firmware/stock/`, `firmware/builds/` paths in history | **0** |
| Blobs >500 KB | **0** (max blob 33,440 B, all text) |
| Secrets / home paths / private keys | **0** content matches |
| GitHub Release assets | `v0.1.0` has **0 assets**; source-only |
| Working tree | clean; ignored build artifacts only |

**Gaps to fix at #40 (public repo is already public):**

1. no CI/pre-commit binary guard; `git add -f` bypasses `.gitignore`;
2. `.gitignore` lacks `*.ORF`, `*.JPG/.jpg`, `*.png`, `*.rom`, `*.dump`, `*.elf`, `*.img`, `*.zip`,
   `SD card files/`;
3. GitHub secret scanning, push protection, and `main` branch protection are disabled;
4. the `v0.1.0` release body says "Stock v1.1 `0x100` restore included" while the release has 0 assets —
   the README is correct (firmware is not distributed); the release text needs correction.

No history rewrite, force-push, or visibility change was performed.

---

## 11. Issue tracking

- Tracker: [#35](https://github.com/hessius/Caduceus-EM10IV/issues/35)
- Early infra: [#36](https://github.com/hessius/Caduceus-EM10IV/issues/36)
- Tier -1: [#37](https://github.com/hessius/Caduceus-EM10IV/issues/37)
- Tier 0: [#38](https://github.com/hessius/Caduceus-EM10IV/issues/38)
- Tier 1: [#39](https://github.com/hessius/Caduceus-EM10IV/issues/39)
- Public release: [#40](https://github.com/hessius/Caduceus-EM10IV/issues/40)
- Tier 2.1–2.6: [#41](https://github.com/hessius/Caduceus-EM10IV/issues/41)–[#46](https://github.com/hessius/Caduceus-EM10IV/issues/46)
- Community backlog: [#48](https://github.com/hessius/Caduceus-EM10IV/issues/48) (custom focus bracketing)

---

## 12. Gate 0 conclusion and next steps

**Conclusion:** proceed with early infrastructure (#36). The audit found no blocking legal issue and no
missing Tier -1 engine that requires a design detour; the combined build is feasible after deduplicating
the look pipeline and moving the Color Wheel resolver to Section 3. Tier -1/Tier 0 remain research/port
work, not blockers for #36.

**Next:**

1. land #36 with the 3-way `om-emu` matrix (art-mode / color-wheel / both), stock-preservation checks, and
   deterministic binary audit;
2. start #37 (Tier -1) with the `BUNDLES.BIN` decision and split-tone/base-curve feasibility;
3. start #38 (Tier 0) menu-row tracing in parallel where independent;
4. correct the `v0.1.0` release body and add the binary guard as early #40 work because the repo is public.

**Known assumptions:**

- The Section 1/3/9 layout above is measured from the current stock image; any later module change must
  re-run the allocator/audit.
- `analysis/guess` addresses in this report are leads, not camera-tested facts.
- No hardware flashing or camera interaction is part of this phase.

---

## 13. Post-audit update (2026-12-05)

The combined `--film-entry=both` build from #36 / PR #50 was **camera-tested by the user**: film simulations
appear in both ART Filter and Color Creator and function as expected, with no crash/freeze reported. This is
a functional pass (`camera-tested`), not the full combined edge/stress gate; the latter is still required
before a release that includes `both`. The release artifact remains `v0.1.0` (ART only).
