# New patch-space sources (E140 v1.1, research for v0.5.x+)

Branch `research/v050-space-sources`, 2026-12-14. Goal: space that loads **early** (with or before
Sections 1 / 7, i.e. before Sec 6) so features can stack without section gates, plus more late space.
Labels as AGENTS.md: `camera-tested` / `emulator-only` / `analysis/guess`. Nothing in this file is
camera-tested yet except where it cites an earlier camera result.

## 0. Summary (ranked)

| # | Source | Range | Bytes | Loads | Risk | Verdict | Label |
|---|---|---|---:|---|---|---|---|
| 1 | **Sec 7 extension** (2026-12-15 note: copied after Sec 2, so usable only for code reached through a gate or from Sec 7-9 sites; Sec 1 ext is the valuable early one) (`section_end(7)` word `0x600457d4`) | `0x61379000..0x613bd000` | 278,528 | 2nd (right after Sec 1) | low–medium | **probe, then use** | `analysis/guess` + `emulator-only` |
| 2 | **Sec 1 extension** (`section_end(1)` word `0x600457ac`) | `0x60210800..0x6023f800` | 192,512 | 1st | low–medium | **probe, then use** | `analysis/guess` + `emulator-only` |
| 3 | Sec 6 extension, rest of its gap | `0x6122c000..0x612c7000` | 634,880 | 7th (late, as today) | low | probe (same mechanism as the camera-tested +64 KiB; OM-3 proved its full gap) | `analysis/guess` + `emulator-only` |
| 4 | Reset-head copy tail (no loader change) | `0x600d00a0..0x600d0800` | 1,888 | before every section | shares the page with the exception stubs, copied by the reset head | **REJECTED (AGENTS.md rule 4)**: not probed, no writes in `0x600d0000..0x600d0800` | `analysis/guess` |
| 5 | Sec 2 / 3 / 4 / 5 extensions | gaps `0x6055b800..`, `0x605b2000..`, `0x60747800..`, `0x60b8f000..` | 129,536 / 35,328 / 77,824 / 98,304 | 3rd–6th | low–medium | not probed yet (1 + 2 cover early needs) | `analysis/guess` + `emulator-only` |
| 6 | IRAM staging tail | `0x6143d4e0..0x6143e200` | 3,360 | before every section | high (bytes are also copied into IRAM `0x47000800..0x47002000`) | **no** | `analysis/guess` |
| 7 | Dead stock code/data in Sec 1 / 7 | scattered | < ~5 KB found | — | high (proof cost) | **no** while 1–3 are open | `analysis/guess` |
| 8 | Heap (`malloc`) / compressing our tables | RAM | KBs–100s of KB of RAM, 0 B of code | runtime | low | already used for data; not a code source | `analysis/guess` |

Recommended path: one camera session with `v0.5.0-probe-space` (§4) proves 1–3 together. If Sec 1 / Sec 7
pass, move early code (section gates' targets, Sec 1/2/7 tail users) into them and drop most gates; if Sec 6
rest passes, late features stop competing for the 64 KiB window.

## 1. Section extension

### 1.1 How the Sec 6 extension works (and why it is the only mechanism we need)

- The boot loader task (`0x60044ef0..`, Sec 0 / base code) calls `load_section(n)` (`0x600457f5`) in the order
  **1, 2, 3, 4, 5, 6, 7, 8, 9** (corrected 2026-12-15; earlier text said 1, 7, 2, ...), waiting on flags in `0xa272e43c` between some of them (after 1: bit `0x40`;
  after 2: bit `0x4000`, then the 32-B image trailer copy `0x41f9ffe0 -> 0x6191ffe0`; after 4: `0x10000`;
  after 6: `0x80`). `analysis/guess` (disassembly).
- `load_section(n)`: `end = section_end(n)` (`0x60045794`, a 9-way switch of `mov imm32,d0`), `start/src` from the
  descriptor table `0x600269d8` (`{start, flash_src, start}` × 9, `flash = run-time - 0x1f980000` for all
  sections), `flash_copy(0x6005bc80)(len = end - start, dst = start, src)`, run the section's constructor table
  (`0x6018dff8..`: Sec 2 12 entries at `0x6055b660`, Sec 5 38 at `0x60b83220`, Sec 6 71 at `0x6121bc6c`,
  Sec 7 5 at `0x61378c54`), then OR bit n-1 into `COPIED` `0xa272e474`.
- **The extension = raising one immediate**: the case word in `section_end`. No header size field, no
  per-section checksum: the update container's own checksums are recomputed by the builder over the whole
  `0x100` image (round-trip verified), and the gap bytes are part of that image, so they are flashed and the
  loader copies whatever lies below the new end. Sec 6: `0x600457cc` `0x6121c000 -> 0x6122c000`
  (`camera-tested`, every release since v0.3).
- Case-word sites (immediate of `fc cc imm32`): Sec 1 `0x600457ac`, 2 `0x600457b4`, 3 `0x600457e4`,
  4 `0x600457bc`, 5 `0x600457c4`, 6 `0x600457cc`, 7 `0x600457d4`, 8 `0x600457dc`, 9 `0x600457ed`.
- Other readers of `section_end`: only `0x600458d3` / `0x60045980`, both `section_end(9)` (the upper bound of a
  bus/memory-region setup `0x60058c66` over `[section start .. end of Sec 9]`). So moving the Sec 1 / 6 / 7 end
  words changes nothing but the copy length. `analysis/guess` (disassembly + `fw.py xref`).
- Upstream evidence (OM-3, `E147`, `camera-tested` by its owner, refs/caduceus-om3/research/NOTES.md GX1–GX4):
  the same word move worked for +4 KiB, +64 KiB, +256 KiB and finally the **whole** Sec 6 gap; pattern words
  stayed intact over 35+ passes with RAW+JPEG bursts, video, Wi-Fi; the un-extended gaps held stale garbage
  (not 0xFF) and never changed during a run. Only Sec 6 was ever moved there; "other sections' end words need
  their own probe". Not E140 evidence (rule 6), but the loader shape is identical.

### 1.2 What lies after each early section's `loaded_end`

| Sec (load order) | Gap | Image bytes | Code `imm32` refs into it | om-emu pre-boot pattern (`e140_spaceprobe.mjs`) |
|---|---|---|---|---|
| 1 (1st) | `0x60210800..0x6028f800` | `0xFF` to `0x6023f800`; then **.data init blobs** `0x6023f800..0x6026cf00`, `0x6027f800..0x60284100`, `0x60287800`, `0x6028b800` (copied by the reset head to `0xa1f98540`, `0xa1fd8540`, `0xa1fe0540`, `0xa1fe4540`, i.e. RAM elsewhere) | none in `0x60210800..0x6023f800` except the end word itself | 192,512 B intact after boot and after the session |
| 7 (2nd) | `0x61379000..0x613bd000` (Sec 8 is empty: start = end = `0x613bd000`) | all `0xFF` | none except the end word | 278,528 B intact |
| 2 (3rd) | `0x6055b800..0x6057b200` | all `0xFF` | none except the end word | intact |
| 3 (4th) | `0x605b2000..0x605baa00` | all `0xFF` | none except the end word | intact |
| 4 (5th) | `0x60747800..0x6075a800` | all `0xFF` | none | intact |
| 5 (6th) | `0x60b8f000..0x60ba7000` | all `0xFF` | none except the end word | intact |
| 6 (7th) | `0x6122c000..0x612c7000` (after our +64 KiB) | all `0xFF` | none | intact |

- RAM consumers: `.data`/`.bss`/globals live at `0x62xxxxxx` (`0xa2…` uncached alias, e.g. `COPIED`
  `0xa272e474`), `malloc` pools at `0xa1bce7c0..`, `0xa1dd8d40..`, `0xa1f8d800..0xa1f98540`, reset-head `.data`
  copies at `0xa1f98540..0xa1fe4544`; om-emu's own lab scratch is `0xa2021000..`. All are **above** the image end
  `0x6191ffe0`; none falls in a gap. The uncached alias (`+0x40000000`) was searched too.
- "Code `imm32` refs": every `fc xx imm32` move/load/store/add in the loaded sections whose immediate (or its
  `0xa…` alias) falls in the range. Aligned data words that look like pointers into the gaps do exist (e.g. 115
  for Sec 7) but at the same density as in `0x6122c000..0x612c7000` (213), which is unused, and in the
  camera-tested Sec 6 window before it: noise (code bytes / packed fields), not pointers. `analysis/guess`.
- om-emu pre-boot probe (`emulator-only`): `port/scripts/e140_spaceprobe.mjs` writes a position-dependent pattern
  into the run-time image **before** the firmware starts (the older `e140_gapprobe.mjs` filled after boot) and
  checks it after boot and after the gap-probe session (stills, playback, menus, Color Creator,
  Setup → Firmware, dials). Stock image: 0 bytes changed in every range of the table above (and in rows 4 and 6
  of §0). om-emu cannot show whether the camera copies a range, nor writes by DMA masters it does not model, nor
  the boot ROM / boot loader (which run before the emulated reset head). Hence the camera probe (§4).

### 1.3 Answers

- **Can the same mechanism extend an early section?** Yes, mechanically identical: Sec 1 word `0x600457ac`
  (`0x60210800 -> 0x6023f800` max, stop before the `.data` init blob), Sec 7 word `0x600457d4`
  (`0x61379000 -> 0x613bd000` max = Sec 8 start). Copy time: `+470 KiB` of flash reads; Sec 6 (6.6 MB) already
  loads in the same boot, so this is a few % more. `analysis/guess`. Is the RAM unused at runtime? Statically no
  reference, om-emu no write (`emulator-only`); the camera probe answers it (§4).
- **Can Sec 6 grow beyond `0x6122c000`?** Yes, to `0x612c7000` (Sec 7 start, +620 KiB), same evidence class; OM-3
  proved the equivalent full gap on camera. Late-loaded, so it does not help early hooks.
- **Make Sec 6 load earlier?** Only by changing the loader task's order (code in the boot path): **no** (rule 4,
  and the wait flags between loads are synchronisation with other tasks).
- **Copy an "early pool" ourselves from an early hook?** Possible (`flash_copy` `0x6005bc80` from a Sec 1 hook into
  a gap), but strictly worse than extending Sec 1 / 7: same RAM question, needs code + a hook that runs before
  anything uses the pool, and an extra failure mode. Not pursued.
- **Reset-head copy tail** (row 4): the reset head (`0x600201e7`, `call 0x6002144e`) copies
  `0x60030000..0x600d0800` (end word stored at `0x6218d980`, read only there) before the loader task runs. The
  base image's data ends at `0x600d009a` (exception stubs `0x600d0020..0x600d0098`, their addresses written to
  `0x8000..0x801c` by `0x60026efa..`); `0x600d00a0..0x600d0800` is `0xFF` inside the copy: **1,888 B loaded before
  every section, no loader change**. `0x600d0800..0x600d7800` is not copied (forbidden). **REJECTED** (coordinator
  review, 2026-12-14): the range shares the page with the exception stubs and is copied by the reset head, too close
  to AGENTS.md rule 4 (bootloader / early reset vectors / recovery path stay 100 % stock). No recipe writes
  `0x600d0000..0x600d0800`; `feature_space_probe` refuses edits there.
- **IRAM staging tail** (row 6): the reset head copies `0x6143ca00` (+`0x1800`) from flash to DRAM and then to IRAM
  `0x47000800` (`0x60020297..`, `0x60026f5e..`; IRAM stack top `0x470007fc`). Bytes put in the `0xFF` tail
  `0x6143d4db..0x6143e200` would also land in IRAM (whose tail may be runtime data). Rejected.

## 2. Dead stock code / data inside early sections

Proof bar (task): no xrefs incl. indirect/jump/function-pointer tables, and an argument for why it cannot be
reached. Findings (`analysis/guess`):

- **Sec 1 debug-shell commands** (lens debug, `sc`/`bc` debug, EXIF debug IFD: 91 debug-ish strings,
  `0x6019c9e6..0x601a5bf7` area). Not provably dead: e.g. "sc debug commands" `0x601a4614` is loaded by
  `mov 0x601a4614,a0` at `0x600fa584` and printed through `0x6002247c` (the debug shell's print helper) by a
  command's help routine; such handlers are reached through command tables from the debug console (UART/USB),
  i.e. by pointer, not by direct call. Reclaiming them means also editing the
  registration (more stock edits in boot-time code) for a few KB. **No.**
- **Sec 7 AV framework** (`CAvfw…`, `CAvpi…` C++ components, H.264/LPCM/audio codec wrappers): live movie path;
  its filename strings are `__FILE__` arguments of assert/log calls. **No.**
- **Zero/0xFF runs inside sections** (Sec 1: 132 runs ≥ 64 B, 21,796 B; Sec 7: 5 runs, 4,817 B incl. the 920-B
  tail): the large ones are zero-initialised records inside the loaded image (e.g. `0x61373e5d` 3,507 B), i.e.
  variables or tables read at run time, not padding. Proving each unread would need a read watch over every
  camera mode. **No** (the tails are already counted in FACTS).
- **Other-body / missing-hardware branches** (features the E-M10 IV lacks: Hi-Res Shot, focus stacking, Live ND,
  mic/headphone jacks…): the shared code is selected by capability tables and property validators at run time,
  so "unreachable" would have to be proven per table entry; no candidate found that a single-site proof covers.
  The one proven unused pool we know is **data in property storage**, not code space: per-ART keys
  `0x44D1`/`0xF5E1`/`0xF5F1` idx 10..18 (FACTS, #119).
- Verdict: none of these reaches the proof bar at a size worth the risk while §1 offers ~470 KiB of early space
  through a camera-tested mechanism. Revisit only if the Sec 1/7 probe fails.

## 3. Other sources

- **Heap**: `malloc` `0x60022782` (class 0 ≤ 128 B, class 1 ≤ 2 KiB, class 2 ≤ 16 KiB, pools in §5 of
  space_audit.md). Already used for SD file buffers (LOOKS.BIN, GUIDES-style blobs on OM-3). Gives RAM for
  *data* (decompressed tables, look caches), never code that must exist before the SD card mounts. Not a code
  source; use it to move big runtime tables out of flash-loaded space if needed.
- **Compressing our own tables** (art_ux menu tables 27.5 KiB in the Sec 6 extension, popup descriptors): a
  decompressor + heap buffer could halve them, but the tables are read by stock code through pointers we patch at
  build time, so they would have to be rebuilt in RAM before first use (an early hook + allocation): complexity and
  a new failure mode for ~15 KiB. Not worth it if §1 holds.
- **Uncached alias**: `0xa…` = `0x6…` + `0x40000000` is the same DRAM (om-emu `mem.mjs`, upstream OM-3 DMA notes):
  no extra space, only a different cache view.
- **Section gates** (the other agent's work): each early-hook → Sec 6 target costs a ≥ 26-B gate in a Sec 1/2/7
  tail. With code in the Sec 1 / Sec 7 extensions, hooks in Sec 2–6 can call it directly (target loads earlier; CORRECTION 2026-12-15: true for the Sec 1 extension only, Sec 7 loads after Sec 2..6 so needs a gate
  than the site): the gate pools stop being the bottleneck.

## 4. Camera probe: `v0.5.0-probe-space` (+ fallback `v0.5.0-probe-space-early`)

Design (modelled on OM-3's GX probes, surfaced like `safety_step3_text`'s version string):

- **Build flags** `--space-probe` (`feature_space_probe`) / `--space-probe-early` (`feature_space_probe_early`), on
  the rs-probe base (full-ux `--sharp-off`, video_rot default), fw label 0.5. DIAGNOSTIC: the probe modules live
  in `PROBE_MODULES` (`build_em10iv.py`), not in `port/config/modules.json`; their marker ranges are allowlisted
  only when the probe module is part of the build/recipe (also on `--from-edits`).
- **Loader words**: `section_end(1)` `0x600457ac` → `0x6023f800` (+188 KiB), `section_end(7)` `0x600457d4` →
  `0x613bd000` (+272 KiB), and (full probe only) `feature_sec6_ext`'s word `0x600457cc` → `0x612c7000` (+620 KiB
  beyond today's `0x6122c000`; product code still limited to `0x6121c000..0x6122c000` by the audit). The reset-head
  tail (row 4) is rejected and not probed.
- **Markers**: every 4 KiB block of each range starts with `{"E14X", block, ~block, region}`, the rest stays
  `0xFF`; the first block of each region also holds an 8-B stub `mov 0x5350000n,d0; rets`. Uncopied DRAM holds stale
  garbage (OM-3 GX1: gaps never read as 0xFF), so a correct marker + all-`0xFF` filler can only come from the
  loader's copy.
- **Checker** `sp_fw` (444 B with its table, 420 B early, Sec 6 extension `0x6122bc40`, the rs-probe window; conflicts with
  `--rs-probe`): the first `fw_text_setter` call of the Setup → Firmware builder (`0x60d795e1`, Sec 6 site → Sec 6
  extension target, no gate) calls it; it checks every block of every region (~1.1 MB of word compares, a few ms),
  calls each region's stub only if its 8 bytes match, stores sticky per-boot results and rewrites the Body row:
  label `1?7?6?` (status after each region name: `Y` loaded + intact + stub ran, `C` intact but the stub returned
  a wrong value, `N` a marker or filler word changed — partial copy or overwritten since an earlier good check,
  `X` first marker missing — not loaded, `-` not probed) and the version box = number of checks (001…999).
  Then it tail-jumps to the stock setter with the call's own arguments/frame (d0/d1/a0/a1/MDR restored).
- **Fail-safe**: if a range is not copied the checker only reads stale RAM (no call into it); nothing else in the
  firmware reads the probed ranges. The risk is the copy itself (a boot-time user of the RAM being overwritten):
  hence the `-early` fallback (no Sec 6 change) to bisect in the same session.
- **Emulator** (`emulator-only`, `node port/scripts/verify_space_probe.mjs EDITS [early]`): om-emu maps every range,
  so the first check reads `1Y7Y6Y`; poking the Sec 7 head + one Sec 1 filler word then reopening gives `1N7N6Y`;
  a fresh session with a garbage Sec 1 head and one bad Sec 6 marker gives `1X7Y6N`; the run count advances per
  screen build (2 per open in om-emu). The Firmware screen rendered the earlier 8-char form `BY1Y7N6Y : 004` legibly (om-emu screenshot); the label is now 6 chars.
- **What one camera session proves** (checklist: `phase4_hardware.md` §26): boots with all three loader words moved
  (Sec 1 / Sec 7 / Sec 6 loads and the code paths in between survive the longer copies); each range is copied
  (`Y` vs `X`) and executable (`Y` vs `C`) on the first check after boot; nothing overwrites them during stills,
  RAW+JPEG bursts, 4K video, playback, menus, ART filters, Wi-Fi/Bluetooth (still `Y` with a higher count after
  use); repeat after a power cycle. If the full probe does not boot, the restore card plus `-early` separates
  "Sec 6 rest" from "early sections".

### 4.1 Builds (2026-12-14, rebuilt without the reset-head tail after review)

| Tag | Flags | `DCOLYMP/E1409999.BIN` SHA-256 | Label when all good |
|---|---|---|---|
| `v0.5.0-probe-space` | `--film-entry full-ux --sharp-off --space-probe --fw-version 0.5` | `9c74db96469240e11f5254ae4b7af4d42ccc8548ae5b413a61a834e33d44126d` | `1Y7Y6Y` |
| `v0.5.0-probe-space-early` | `--film-entry full-ux --sharp-off --space-probe-early --fw-version 0.5` | `4286bf44bc56b41a8e6247b175fbd2fb8b8041ef2e1a92548b41e14692629100` | `1Y7Y6-` |

Both recipes rebuild byte-identically with `--from-edits`; `node port/scripts/test_em10iv_emu.mjs` (incl.
`--package-all`, which now also audits `caduceus_both_full_ux_space_probe[_early]`) passed on this branch;
`verify_space_probe.mjs` passes on both recipes (`emulator-only`). Camera checklist: `phase4_hardware.md` §26.

### 4.2 After the camera result

- `1`/`7` = `Y` after use → add `sec1_ext` / `sec7_ext` placement ranges to the audit (like `SEC6_EXT`) and to
  `section_gate.py` (`CADUCEUS_REGIONS`, `section_of`: code there counts as Sec 1 / Sec 7; CORRECTION 2026-12-15: only Sec 1 code is reachable from Sec 2–6 hooks without a gate, Sec 7 is copied later). Start with the gate targets and the early-hook code now squeezed into the Sec 1/2/7 tails.
- `6` = `Y` → raise `feature_sec6_ext`'s word to `0x612c7000` (or as far as needed) for late features.
- Any `X`/`N`/`C` or a boot failure → that range stays forbidden; record it in FACTS / space_audit.md.

## Camera result (2026-12-15, `camera-tested`)
`v0.5.0-probe-space` Body row `1Y7Y6Y : 002`: the Sec 1 extension, the Sec 7 extension and the Sec 6 rest are loaded and executable on camera. Limits: count 002 is few checks; unknown whether read before or after the use steps (burst, 4K, playback); a check after heavy use and after a power cycle is still open. Sec 1 is the valuable early one. No feature uses any of the three yet.
