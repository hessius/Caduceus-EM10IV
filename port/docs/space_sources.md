# New patch-space sources (E140 v1.1, research for v0.5.x+)

Branch `research/v050-space-sources`, 2026-12-14. Goal: space that loads **early** (with or before
Sections 1 / 7, i.e. before Sec 6) so features can stack without section gates, plus more late space.
Labels as AGENTS.md: `camera-tested` / `emulator-only` / `analysis/guess`. Nothing in this file is
camera-tested yet except where it cites an earlier camera result.

## 0. Summary (ranked)

| # | Source | Range | Bytes | Loads | Risk | Verdict | Label |
|---|---|---|---:|---|---|---|---|
| 1 | **Sec 7 extension** (`section_end(7)` word `0x600457d4`) | `0x61379000..0x613bd000` | 278,528 | 2nd (right after Sec 1) | low–medium | **probe, then use** | `analysis/guess` + `emulator-only` |
| 2 | **Sec 1 extension** (`section_end(1)` word `0x600457ac`) | `0x60210800..0x6023f800` | 192,512 | 1st | low–medium | **probe, then use** | `analysis/guess` + `emulator-only` |
| 3 | Sec 6 extension, rest of its gap | `0x6122c000..0x612c7000` | 634,880 | 7th (late, as today) | low | probe (same mechanism as the camera-tested +64 KiB; OM-3 proved its full gap) | `analysis/guess` + `emulator-only` |
| 4 | Reset-head copy tail (no loader change) | `0x600d00a0..0x600d0800` | 1,888 | before every section | medium (sits after the exception stubs) | probe; small early pool | `analysis/guess` + `emulator-only` |
| 5 | Sec 2 / 3 / 4 / 5 extensions | gaps `0x6055b800..`, `0x605b2000..`, `0x60747800..`, `0x60b8f000..` | 129,536 / 35,328 / 77,824 / 98,304 | 3rd–6th | low–medium | not probed yet (1 + 2 cover early needs) | `analysis/guess` + `emulator-only` |
| 6 | IRAM staging tail | `0x6143d4e0..0x6143e200` | 3,360 | before every section | high (bytes are also copied into IRAM `0x47000800..0x47002000`) | **no** | `analysis/guess` |
| 7 | Dead stock code/data in Sec 1 / 7 | scattered | < ~5 KB found | — | high (proof cost) | **no** while 1–3 are open | `analysis/guess` |
| 8 | Heap (`malloc`) / compressing our tables | RAM | KBs–100s of KB of RAM, 0 B of code | runtime | low | already used for data; not a code source | `analysis/guess` |

Recommended path: one camera session with `v0.5.0-probe-space` (§4) proves 1–4 together. If Sec 1 / Sec 7
pass, move early code (section gates' targets, Sec 1/2/7 tail users) into them and drop most gates; if Sec 6
rest passes, late features stop competing for the 64 KiB window.

## 1. Section extension

### 1.1 How the Sec 6 extension works (and why it is the only mechanism we need)

- The boot loader task (`0x60044ef0..`, Sec 0 / base code) calls `load_section(n)` (`0x600457f5`) in the order
  **1, 7, 2, 3, 4, 5, 6, 8, 9**, waiting on flags in `0xa272e43c` between some of them (after 1: bit `0x40`;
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
  every section, no loader change**. `0x600d0800..0x600d7800` is not copied (forbidden). Risk is medium only
  because it shares a page with the exception stubs (we would only append; the stubs and the copier stay stock).
- **IRAM staging tail** (row 6): the reset head copies `0x6143ca00` (+`0x1800`) from flash to DRAM and then to IRAM
  `0x47000800` (`0x60020297..`, `0x60026f5e..`; IRAM stack top `0x470007fc`). Bytes put in the `0xFF` tail
  `0x6143d4db..0x6143e200` would also land in IRAM (whose tail may be runtime data). Rejected.
