# E140 v1.1 Quick Facts (read this before `address_map.md`)

Compact index of the verified facts agents need most. Full detail and evidence: [address_map.md](address_map.md), [space_audit.md](space_audit.md).
Labels: `camera-tested` / `emulator-only` / `analysis/guess`. Inspect bytes with `python3 port/scripts/fw.py dis|read|find|xref` — do not write ad-hoc decode scripts.

## Firmware
- Stock: `OLY_E_140_1100_0000_0000.BIN`, 111,017,984 B, SHA-256 `73b42ea5…d212cd`.
- Main code `0x100`: base `0x60020020`, 26,214,336 B, SHA-256 `5f2bfb36…ade1fa5`. ART thumbnails live in `0x102` (`RES_MODE_PIC`); `om-emu` loads only `0x100` + `0x101`.
- Section load order `1,2,3,4,5,6,7,8,9` (corrected 2026-12-15, `analysis/guess` from disassembly; see `load_order_check.md`; older text said 1,7,2,...); `COPIED` bitmask `0xa272e474` (bit n-1 = section n).
- Section 1 extension (`feature_sec1_ext`, v0.5.2): `0x60210800..0x60220800` (+64 KiB, word `0x600457ac`), copied with Section 1; intact and callable while only 4 of 9 sections were loaded in `v0.5.2-probe1` (`camera-tested` 2026-12-21; Wi-Fi not tested) ([v0.5.2_sec1_ext_probe.md](v0.5.2_sec1_ext_probe.md)). Usable for features; not yet a gate pool / relocation window in the builder.
- Section 1 extension, part 2 (`feature_sec1_ext2`, `--sec1-ext2`, off by default): `0x60220800..0x6023f800` (+124 KiB). Loaded and executable in `v0.5.0-probe-space` (`camera-tested` 2026-12-15, two checks); with features `emulator-only`. The first part has 48 bytes left with all v0.5.3 options ([v0.5.4_space.md](v0.5.4_space.md)).

## Free space (code/data ONLY here)
- Proven section tails (7,796 B total): `0x60210078` 1928, `0x6055b690` 368, `0x605b18c0` 1856, `0x607477c0` 64, `0x60b8ee40` 448, `0x6121bd88` 632, `0x61378c68` 920, `0x6143a1d4` 1580.
- Extended Sec 6 (`feature_sec6_ext`, `section_end(6)` → `0x6122c000`): `0x6121c000..0x6122c000`, sentinel `E14S` @ `0x6121c000`. Layout: `0x6121c040` atlas hook; `0x6121d000` art_ux code; `0x6121f000..0x61227000` art_ux tables; `0x61227000..0x61227610` split-tone RAM; `0x61227800..0x61227bc0` CC trims `cc_trim` (#117; all dials 0 → returns the LOOKS.BIN record, no copy, #115), `0x61227bc0..0x61227c00` trimmed CC record copy `cc_rec` (runtime scratch); `0x61228000` gamma code; `0x6122a000` halation_cpu; `0x6122a100..abe0` #119 popup table; `0x6122ad80..ae00` ir_swap (#39); `0x6122ae00` sharp_off; `0x6122a100..0x6122ae00` relocated popup descriptor table (#119, 116 × 24 B used, ≤ 127); `0x6122ae00` sharp_off `sh_get`; `0x6122b000..` section gates for Sec 6 sites. `0x6122bc00..0x6122bc28` `feature_movie_log` `ml_e` (#124, window to `0x6122c000`).
- **#51 layout v2 (builder default since 0.5.0; `--layout legacy` explicit; `camera-tested` boot in `v0.5.0-test-v2`, rc2 loop was the gate placement, [load_order_check.md](load_order_check.md)):** `0x61225000..0x61227000` = allocator-placed relocation window (core, halation, halation_cpu early pieces; art_ux menu tables now end below `0x61225000`). XPan (`--xpan`) and Log video (`--movie-log`) are default ON in layout v2 (opt-out via `--no-xpan` / `--no-movie-log` in `caduceus_install.py`). With the Sec 6 extension the Sec 1/7/2 tails hold **only section gates** (max stack: 609 of 3,216 B). Budget + inventory: [space_budget.md](space_budget.md) (`emulator-only`).
- 9 inter-section gaps (7,080,832 B): **FORBIDDEN**.

## Section load order (#114 root cause)
- Camera copies sections **1,2,3,4,5,6,7,8,9** one at a time during boot (`load_section` ORs bit n-1 into COPIED `0xa272e474`; stock waits via `0x6004587a`). Consequence: the Sec 7 tail is NOT early space for Sec 2..6 hook sites (gates belong in the Sec 1 or Sec 2 tail); the one proven-safe Sec 7 gate is video-rotation site `0x603e0f40`, whose task starts only after waits for sections 7, 8 and 9. Code in an early section can run before a later one is in DRAM. **om-emu pre-loads everything (COPIED = `0x1ff`) and cannot show this.**
- So a hook may only jump to code in a section copied no later than the hook site's section. Every build also runs `section_gate.reach_audit`: code behind an *ungated* hook may not reach (branch/call/address) a later-loaded section (#51). `port/scripts/section_gate.py` gates every far hook on COPIED bit 8 (`btst 1,(0xa272e475)`) and the build fails on any ungated violation. New hook site → add a template there.

## Core APIs (`analysis/guess` unless noted)
| Name | Addr | Notes |
|---|---|---|
| `load_section` / `section_end` | `0x600457f5` / `0x60045794` | `emulator-only` |
| `malloc` / `free` | `0x60022782` / `0x600227b4` | d0 size → a0 |
| `get_tid` | `0x600317ac` | |
| `prop_getter` / `prop_setter` | `0x6005e96f` / `0x6005ea20` | `(d0 key, d1 idx, a0 0[, a1 val])`; lock-free |
| `fopen/fclose/fwrite/fread/ftell/fseek` | `0x60634d6b/d74/df0/efa/f88/ff2` | |
| `MEDIA_STATUS` SD | `0x61fa9020` | `0xf000` = mounted |
| `HLS_TID` / `p_handle_u16` | `0x622ca680` / `0x622ca682` | state block `P` = `0xa1b00000 + (h<<7)`, magic `E14P` (`emulator-only`) |
| `rec_limit` | `0x603274b0` (entry `0x603274b5` via `call [d2],28`) | 1740 s imm `0x603274ce`, 7200 s imm `0x603274d3`; remaining-time clamp `mov 1740,d1` imm `0x6032695b` (#143 `feature_rec_limit`, `emulator-only`) |
| `fw_text_setter` | `0x60d480fe` | step-3 version string |
| Setup → Firmware widget rects | Body label `0x6102a280`, `:` `0x6102a2c0..2ff`, Body version box 1-ver `0x6102a300` / 2-ver `0x6102a340` | `{s16 x,y,w,h}` ×2 (640 / 720); text clips per pixel to the rect, version boxes centred, 46 px (v0.5.1_fw_label.md, `emulator-only`) |
| Edit Filename char list | `0x604cdbf6` (37 B ` 0-9A-Z`), counts at `0x604d09e8 + n*0x14` (sids 147..154) | padding `0x604cdc1b` (`feature_filename_us`, `analysis/guess`) |
| ISO-Auto Upper Limit / Default | sid 112 / 172, list `0x604cdb54` (22 s16 Sv, ISO 200..25600) | `emulator-only` (v0.5.1_iso_filename.md) |

## Hook sites in use
| Hook | Site (displaced bytes) | Resume | Status |
|---|---|---|---|
| S1 appevent | `0x602d70a1` `cd 2d 01 f0 24` | `0x602d70a6` | `camera-tested` |
| appevent join (SD boot load) | `0x602d70a6` (8 B) | `0x602d70ae` | `emulator-only` |
| `cc_sel` / `cc_hl` (HSL) | `0x603bd31a` (7 B) / `0x603bd337` (6 B) | `0x603bd33d` | `emulator-only` |
| `fs_hook` CCM+tone | `0x603be46b` | — | `emulator-only` |
| WB CC gate | `0x603c2862` (9 B) | run `0x603c286b` / skip `0x603c2c09` | `emulator-only` |
| gamma / split tone | `0x603bbdd0` (5 B call gamma_select) | `0x603bbdd5` | `emulator-only` |
| `hl_wl` bloom/halation flag | `0x60362471` (7 B) | `0x60362478` / ART builder `0x60362482` | `camera-tested` (stills, #99); live view (#113) `camera-tested` 2026-12-13 |
| `hl_w` Soft Focus weight | `0x603ad6db` (6 B) | `0x603ad6e1` | `camera-tested` (#99) |
| ART effect key | `0x6035712a` `f061a064c00c` | Natural `0x6035711f`, art `0x60357130`, non-art `0x6035713a` | `emulator-only` |
| LV mono | `0x6031968f` `14a068c810` | leaf | `emulator-only` |
| Label builders A/B | `0x60deaf1e` / `0x60deaf9b` | see map §2.5 (B: `d3` not saved) | `camera-tested` (titles) |
| OSD icon draw | `0x60d05896` (7 B) | `0x60d058a0` | `camera-tested` |
| C3D atlas | `0x60c50d86` → `0x6121c040` | — | #3 initials `camera-tested` |
| ART sidebar rows | `0x60de29ae` | `0x60de29b4/b8/c6/c8` | `camera-tested` (3/5-row) |
| IR swap `dev_stage1_ccm` call (#39, `--ir-swap`) | `0x603be3fb` `cd83c1f054` (gated) → `0x6122ad80` | `0x603be400`; out ptr = `(12,d3)+80` | `emulator-only` |
| 4K bitrate words (#39, `--movie-4k-150`, data) | table `0x605374c0` cells `0x60537538/48/58`; ceiling imm `0x603de91f` | — | `analysis/guess` |
| LV SCP Picture Mode tile: tag record builder tail | `0x60df955e` `5c10f050dff030` | (own `ret [d2,d3,a2,a3],48`) | `camera-tested` 2026-12-13 |
| LV SCP Picture Mode tile: renderer show (ART branch) | `0x60da50c7` `272802f16ff063` | `0x60da50ce` | `camera-tested` 2026-12-13 |
| LV SCP Picture Mode tile: widget 202 rect restore | `0x60da4fe3` `43245c102cc800` | `0x60da4fea` | `camera-tested` 2026-12-13 |
| Movie Log (`--movie-log`, #124): +929 writer | `0x6031c64e` `266001f172` (gated; gate may sit in the Sec 1 tail) → `0x6122bc00` | stock `0x6031c653` / hooked store `0x6031c678` | `camera-tested` (v0.5.0) |
| rs probe (`--rs-probe`, #123, diagnostic): rs decider call | `0x602ac1c2` `dd3ea000000008` (gated; gate 26 B, Sec 7 tail in the probe build) → `0x6122bc40` (106 B) | `0x602ac1c9` (store `rs_flg` `0x6223d972`) | decision matrix `emulator-only`; capture not yet camera-tested |
| Sharpness (`--sharp-off`, #38/#119): stills capture Sharpness getter | `0x602b6f86` `dde979daffc00c` (gated) | `0x602b6f8d` | forced −5 `camera-tested` (v0.4.0-rc1 EXIF); row values `emulator-only`; code `0x6122ae00`; ART looks only, Color Creator (pm 9) stock since v0.4.1 (#115) |
| EXIF look name (`feature_exif_name`, `--exif-name`, default ON in v2): `cap_exif_setup` copyright getter | `0x60310cb4` `ddbbdcd4ffc00c` (Sec 2 → Sec 1 gate → Sec 6 ext reloc) | `0x60310cbb` | `camera-tested` 2026-12-17 (v0.5.0-rc11); tags `ImageDescription` `cap+1448` (32 B, `<name>`) + `UserComment` `cap+1668` (`Caduceus <name>`, space-padded) in JPEG & ORF when `cap+24045 == prop(0x9481)` (`exif_name.md`) |

## Props / SIDs (all `camera-tested`)
- sid → prop key table: `0x604d8814 + 4*sid` (u32 = key | idx<<16); e.g. 111→`0x9481`, 461→`0xdd61`, 889→`0x2dd71` (`emulator-only`, matches every camera-tested key).
- Color Creator: Hue `0xe8f1` (sid 617, 0..29), Vividness `0xe909` (sid 618, getter returns -4..+3), Highlight `0x3719` / Shadow `0x3739` (sids 383/384, -7..+7); stock copies them to capture `+24048/+24049` and `+24773/+24774` (`emulator-only`). Strings "Color Creator" `0x04f6` (renders `C:<name>`, max 14 chars, in `P_RING_BUF`, `camera-tested` 2026-12-17), `@A042@Color Creator` `0x0913` (renders `@A042@Color: <name>` in dedicated 64 B Sec 6 ext RAM buffer, `camera-tested` 2026-12-17; `cc_label_sites.md`).
- ART variation `0x44C1`; Pict Mode `0x9481` (`hw_pm` 100..109, 119..124 = ART).
- `0xDD61`: idx0 Grain, idx1 Shadow Amount, idx2 Shadow Tint, idx3 Highlight Tint. `0xDD71`: idx0 Halation, idx1 Highlight Amount, idx2 Halo Color, idx3 **Glow** (sid 890, #113, `camera-tested` 2026-12-13).
- ART submenu popup page → **fixed** SID (value readout ignores the item-list sid): 405→461 Grain, 406→887 Sh Tint, 407→462 Sh Amt, 408→888 Hl Tint, 409→463 Halation, 410→889 Halo Color, 411→464 Hl Amt, 412→890 **Glow** (stock action `[1,890,0,8,412,0]` @ `0x61131444`; `camera-tested` 2026-12-13). All 8 type-5 pages are used; #119 adds more by rewriting the dropped Add-Effect states (below).
- Stock copies `0xDD61[idx]` / `0xDD71[idx]` of the active ART variant into capture `+24046/+24047` (`0x60c665xx`), so these sids also reach stock ART processing for *unassigned* ART slots, and set job+16 bit 0x200000 on Grainy Film / Dramatic Tone with a look active (cleared by `hl_wl` since rc8, `known_issues.md` §3b) (same risk class for every repurposed idx).

## ART submenu: extra pages (#119, `emulator-only`; detail `tier0_sharp_shading.md` §5)
- Group-8 states: linear search by state id (`0x60e413de`); group table `0x611822d4` = `{group, ptr, count}` × 13, group 8 = `0x6117d24c` × 421 (24 B `{state, type, sid, viewer, label, 0}`).
- Spare states (dropped Add-Effect rows, type 4 viewer 54): `0x16f..0x194`, `0x1bc`, `0x1be`, `0x1bf`. `0x18b` = **Sharpness** `{0x18b, 5, 877, 0x19, 0x76, 0}`.
- Popup descriptors: linear search by label over 115 × 24 B at `0x611bd50c`; sole reader `0x60e898e0` (base imm32 @ `0x60e89904`, count imm8 @ `0x60e89919`). Relocated to `0x6122a100` when a build adds pages; label `0x76` = Sharpness.
- Storage: sid 877 → `0xF5F1` idx 10 (validator 539 → `[0..4]`). Per-ART keys `0x44D1`/`0xF5E1`/`0xF5F1` (25 entries) idx 10..18 = ART filters E140 lacks: no sid, never read by the capture/RAW builders (they read by key at E140 idx only). Free pool for future rows.
- om-emu prop registry: `(0xa26ffa84) == 0` → `0xa26ffa88 + (key>>4)*8` = `{u32 count<<16 | key, u32 data}`.

## Job types / classes (`analysis/guess`, shape-matched to E-P7)
- Job-type fn `0x60321cc3` (= E-P7 `0x60313931`): plain stills live view = **`0x0030`**; record path `0x32..0x35` (low nibble from rec+882); recording `0x40`; `+0x100` if rec+276. Stock Grainy Film gate `0x60366506` rejects `0x1xx`/`0x10`/`0x20`/`0x40`/`0x30`/`0x31` for its still path.
- Photo live-view rate (`emulator-only`, #166, `lv_bloom_jitter.md`): `0x60318674` -> `0x60315d8b` -> table `0x604e0f70` byte 0 (rec+276 bits 0-1 clear) = 60 fps in most ART slots, 30 whenever the Soft Focus pass runs. Hook sites `0x60315de6`, `0x6031871a` (8 B). State byte `0x62669395` (padding, real RAM; `0x6266939d` is in use).
- Constructor strip `0x60361941` (= E-P7 `0x60353b15`) clears 0x80 for `0x1xx`/`0x4x` only. With 0x80 the ART builder pushes LV Soft Focus `0x6036b00d`/`0x6036ae94` (C12) for job classes 4..8 (`job+11341`) and the 3-pass still route `0x6036ac36`/`0x6036aca8`/`0x6036ae23` for classes 0..3.

## LV Super Control Panel (P/A/S/M, Custom C1 -> Control Settings = LV-SCP) — tile `camera-tested` 2026-12-13; addresses below `emulator-only`
- om-emu defaults P/A/S/M to LV-C (Live Control), which hangs in `ID_ST_ANIMATION`; set LV-SCP first, then OK opens `SS_MENU_LV/ID_ST_MENU_DTL_SCP` (navigation in `verify_scp_pm_emu.mjs`).
- Picture Mode tile: header = str `0x0a75..` (31-slot picker names); ART tag = str `0x0b10..0x0b28`, `0x06c5/7`, `0x06df`, `0x0d5a/b`, `0x0da7` ("ART3 II", slot order), record `{u16 id, u8 type, u8 style}` at panel+2040 (builder `0x60df9494`, value table `0x61152ff8`). Renderer `0x60da4xxx`: text widget 180 (tag), icon widget 202 (same column, bottom line; rect = widget 181's).
- GUI helpers: set_visible `0x60e775d5` (a0 w, d0), set_icon `0x60e77623` (a0 w, d0 idx, d1 RID), select_icon `0x60e775f9`, icon style `0x60da65d3`; widget rect x,y,w,h u16 at +8; vtable slot 11 (+44) = set_rect(a1 = {x0,y0,x1,y1}).
- P+240..+248 = saved widget-202 rect + moved flag (feature_art_ux); `P+249` = borrowed widget-179 moved flag (restores stock `430,96,244,40` on non-Film-Sim slots, `emulator-only`).
- Film Sim tiles 17..20 (Glow, Border/Halo Color, Grain, Halation; `camera-tested` 2026-12-17 on v0.5.0-rc10/rc11, [scp_art_tiles.md](scp_art_tiles.md)): Sec 6 hooks `0x60dea24f` (`scp_sids_hook`), `0x60df896e` (`scp_hdr_hook`), `0x60e4d303` (`scp_picker_hook`, `viewer=0x19` popup), plus `scp_pm_show_hook`/`scp_pm_rect_hook` full-tile labels on wid 199/179/200/201.

## Custom Menu tables / Lowest S/S (#101, `emulator-only`; detail in `tier0_lowest_ss.md` §8)
- D1 column (mode 93) record `0x61137a10`; column table `0x61137a48`; `.data` RAM = flash init + `0x1d58d40`.
- D1 row-info entries `0x61146044` / `0x61163624` (`{u16 id, u16 n, label 8 B, rows, X}`, 36-B rows); kinds 0x4b/0x4c `0x611333f4`/`0x61133418` (OK tables now redirected by `feature_min_ss`).
- Stock Lowest S/S picker = group-8 state `0x1a6` (sid 1147). **sid 1147 stock default = 2048**; `feature_min_ss` stores 2048 = Auto, 0 = 1/250.
- `feature_min_ss` data: extended Sec 6 `0x61229000..0x612295c4` (reserved to `0x61229600`, `DATA_LIMIT`). `0x61229600..0x61229e00` is `feature_aspect_pano`'s (`--xpan`) SCP aspect tile + live-view icon data block (1,916 B, to `0x61229d7c`); `0x61229e00..0x6122a000` is free.

## Pitfalls already paid for
- Never let an ART-only image pass (GF II work-list, 0x80 Soft Focus, CPU halo) run in a Color Creator capture (#115). **The job key is not a picture-mode test** (`camera-tested` 2026-12-13: base + grain froze a CC look RAW+JPEG capture despite the key-2-only gates; stock `effect_key_map` 0x603570f3 sets the key per job, key 2 possible in CC). ART-only passes resolve looks with `resolve_art_look` (no look when 0x9481 == 9); the key-2 gates stay as a second check.
- Hooks into later-loaded sections crash/hang the camera at boot (#114: P-mode loop, bootdiag loop in every mode). Fixed by section gates; never bypass the audit.
- `call` overwrites `mdr` and writes the return PC at `(0,sp)`; never emit `clr aN` (use `mov 0,aN`).
- `0x622caa00..08` RAM is UNSAFE (inside a 556 B singleton); keep state in block `P`.
- Section gaps look writable in `om-emu` but are not loaded on camera.
- `om-emu` shows `Body : 0.0` on the Firmware screen (stand-in S-CPU version).

## Vertical video (#125, `--video-rot`; `emulator-only`, detail in `video_rotation.md`)
- Orientation getter `0x6006d167` (EXIF code in d0; clobbers d0/a0; `retf`); mute `0x6203c89c`, state `0x6203c8a0`, table `0x61b21834` (state 1..4 → 1/6/3/8).
- Latch byte `0x6203c8ba` (sensor .bss padding, no literal in any alias, reset-cleared). Sec 6 ext `0x6122b400..0x6122b580` = `feature_video_rot` code.
- Hooks (both gated): AVM command dispatch `0x603e0f40` `f82004f0f4` (`mov (4,a0),a0; jmp (a0)`; table `0x60536088` {id, case}: REC_START case `0x603e0f5b`, REC_FREE case `0x603e0f87`); video tkhd serialiser `0x61308ad0` `fad090004304` → `0x61308ad6`. (The `v0.4.1-test-rot` recipe used the call sites `0x603e0f69` / `0x603e0f95` instead.) Video identity constant `0x613714d8`, tkhd builder `0x61307dd1`, serialiser `0x61308ab6`.
- om-emu does not run the orientation module (statics stay 0): test these hooks with debug calls only. Movies: v2026.12.28 and later record a file (`om_emu.md`).

## Movie Log (#124, `--movie-log`, default ON in layout v2; detail in `movie_log.md`)
- Hidden movie modes exist on E140: record +929 (rec68+13) = 1/2 → `effect_key_map` `0x603570f3` b6 → id **2000 Flat / 2001 OM-Log** → `gamma_select` `0x603bb8fd` → `0x604f57a8` / `0x604f59a8` (stock modes `0x604ef3a8`) (`emulator-only`). Job setup `0x60361cfa` zeroes picture params for 2000/2001 (`analysis/guess`).
- +929 sole writer `0x6031c64e` (caller `0x6033471f`, `call [a2],4`, a0 = message A, a1 = rec68+13). A+352/A+353 = hidden props `0x4501`/`0x91b1`[0] (254 Flat, 255 Log); A+332 (u32) == 1 = movie (`analysis/guess`).
- rec68+32 = picture mode `0x9481` (ptr `0xa2735508`, writer `0x6032a54f` at `0x603346c2`). **rec68+29 is NOT picture mode on E140** (it is `0x3719` CC Highlight via `0xa2735560`; E-P7 differs). Pointer table `0x604e3b00..` {key, type, ptr} (`analysis/guess`).
- Muted = `0x9481` value 3 (`analysis/guess`: E-P7 camera log + contrast-family map).

## XPan 65:24 / 21:9 (#38, `--xpan`, default ON in layout v2; `camera-tested` in v0.5.0, addresses from disassembly/om-emu, detail in `xpan_aspect.md`)
- Aspect sid 270 (key `0x3081`): validator record `0x604d1134` (`{270, 0x80, list 0x604cde84 [1,3,2,4,9], 0, count 5}`); stock run `[6,7,1,3,2,4,9]` at `0x604ce2a8`. Main-menu descriptor `0x6115faf0` (list `0x6115f410`, 6 x 12 B, cond `0x6115e618`); SCP / Live Control record `0x6115bbfc` (`{270,5,A 0x6115a9b4,B 0x6115a9f0}`, cond `0x61159150`); Live Control row 16 `0x61150084`. Strings: 241 "Panorama", 2661 "Wide" (English bank = OSD string resource 8).
- Capture W/H getters `0x603fd704` / `0x603fd718` (d0 id, d1 class); split tables W `0x6053b758` / H `0x6053b908` (48 B per id, index id-1); ORF AspectFrame JT `0x6053b664` (index id-1; `0x603f8d11` width-limited, `0x603f8d3a` height-limited).
- Per-id switches (index id): S1 `0x60af5a04`, S2 `0x60af5a30`, S3 `0x60aff0d4`, S4 `0x60aff6c8` (640-class UI sizes), S10 `0x60b10940` (playback frame), S5 `0x60ae6128` (ratio, index id-1), S6 `0x60af2c54` (fit group), CapThr LV boxes S7 `0x60af356c` / S8 `0x60af3598` / S9 `0x60af35c4`.
- LV/AF ratio pair u8 `.data` `0x60245f64 + 2*id`, u16 copy `0x604e1ff2 + 4*(id-1)`; 320x240 bounds `0x604db662 + 8*id`; AF window rows `0x60716f5c` / `0x60716f88` (u16 pairs by id); AF rows/cols chains `0x6066333a` / `0x606633ac` -> `0x6066341a`.
- Hooks (Sec 6 sites, no gate): `af_sel` `0x60dcf86d`, `ag1` `0x60df0298`, `ag2` `0x60df0463`, `mt` `0x60e276e9`, `sv` `0x60e3075f`. `df` `0x60baacef` (AF frame, ids 6/7 -> 16:9, docs/xpan_af.md). Sec 6 ext `0x6122b600..0x6122b680` stubs, `0x6122b700..0x6122b808` option lists (window to `0x6122bc00`).
- om-emu: `SET:270=v` is checked against the validator list (a refused SET ends the session); settings survive `restart` only with an `nvram` file (v2026.12.28 and later, `om_emu.md`).

## Photo borders (#144, `--border`; `camera-tested` in v0.5.0, addresses from disassembly/om-emu, detail in `photo_borders.md`, `photo_borders_lv.md`, `art_sidebar_scroll.md`)
- Needs layout v2 and `feature_movie_still_fx` (the build refuses `--border` with `--no-movie-still-fx`). Code/data 2404 B at `0x612258a8` (v2 reloc window `0x61225000..0x61227000`).
- Setting: sid 878 -> prop `0xF5F1` idx 11 (`0x6250cc1e`), validator record 550 `0x604d19cc` -> stock list `0x604cdf07` [0..10]; 0 = Off, 10..6 = White +1..+5, 1..5 = Black -1..-5. Menu: Picture Mode -> ART -> Border, plus the last row of the ART quick-menu sidebar. That sidebar has a row for every ART image menu option (table, icon ids, sprite map at `0x61224000..0x61224a60`: `art_sidebar_rows.md`).
- JPEG pass: `bd_run` / `cr_bdc`, called from `hlc_sf_final` after the still-job gate: paints only job types `0x0000` and `0x1000`, only buffers with fmt `0x0302`, 4-byte aligned phys, even pitch (R2); lock budget `BD_BUDGET` 6000 pairs (R3). Bit-exact vs `port/scripts/border_model.py` (including 5184 x 3888).
- OSD command list: 1024 commands per redraw, `0x60bae290` drops the rest silently. An RLE bitmap (`fmt` 10/14 without a device bitmap) costs one line command per colour run; a filled rectangle (canvas+72 -> table +92, `0x60d0d460`: d0 x, d1 y, stack w, h, colour) costs one (`emulator-only`).
- Live-view preview: hooks (all Sec 6, no gate) `0x60e2755c` `lv_bdr_build` (Topic 39 +260 builder, 8 B stub), `0x60d9a1b6` `lv_bdr_bind` (Widget 29 updater, call to `gui_set_icon`), `0x60d058a0` `lv_bdr_draw` (`osd_icon_draw`, after `osd_icon_hook`; `a1` is untouched on the stock path). Tag cached at `P+250` (u16; `feature_art_ux` uses `P+40..248`). Stock displayed grids keep working.
- Everything does nothing (stock behaviour) with Border Off, Color Creator (pm 9), no LOOKS.BIN, movie.
- Camera: `camera-tested` in v0.5.0 (`test_logs/phase4_hardware.md` §35 to §41).


## Lens correction button (`feature_lens_corr`, `--lens-corr`; `camera-tested` as a whole in a local test build, detail in `lens_correction.md`)
- Live view distortion getter `0x601f8ac1` (hook `0x601f8b21`), photo/raw copy `0x603f8015` (hooks `0x603f802a`, `0x603f809b`). Switch byte `0xa2682cd8` (0 = stock).
- Used: Sec 1 tail `0x60210768..0x602107b0`; button function 285 / action 28 (unused stock TFT_BACKLIGHT); value lists rewritten from `0x604cd5c4` (to `0x604cd666`, longer with `feature_screenshot`; room to `0x604cd714`).
- Button action switch: table `0x60f34ed0` (action 1..89, index action-1), dispatch `0x60f25a24` (55 x `{value, action, 69}`), permission records `0x60f2c380` (79 x 24 B).

## AF area Small (`feature_small_target`, `--small-target`; works on the camera in 0.5.2J, `camera-tested` as a whole; addresses from disassembly, detail in `small_target_af.md`)
- AF area sid 163 (0 all, 1 single, 2 small, 3 group), validator record `0x604cf500`; small flag sid 1557 = property `0x9a41`, read by the AF driver at `0x60692df6` into `0xa2785dcb`.
- Size of the focus area (640 x 480 units): window `0x60662698` (47 x 33, small 34 x 34 at `0x606627a5`/`a7`), evaluation window `0x60685cf3` (46 x 30, small 34 x 34 at `0x60685cff`; 72 x 72 with lenses that report no data).
- Box pictures: tables `0x611c5580` and `0x611c58c8` (rows `{class, entries, count}`, entry `{kind, picture}`, kind `0x15` = one target). `osd_bitmap_get` `0x60d0c4ff` is hooked by this module, `0x60d0c509` by `feature_aspect_pano`, which needs d0 and d1 = the picture id.

## Screenshot button (`feature_screenshot`, `--screenshot`; `camera-tested` in a local test build: menu, live view, photo and burst afterwards; detail in `screenshot.md`)
- Display unit: latched layer addresses (`0x9c000438..`) lack the top bit on the camera (`camera-tested`: `5f02e000` = `0xdf02e000`); om-emu gives the full address.
- Key filter hook `0x602d70b4` (Sec 2, gated). Key codes: AEL/AFL `0x1208` = sid 47, magnifier `0x1209` = 49, movie button `0x120a` = 48, L-Fn `0x2202` = 56. Button function 3265 (stock name, no action).
- Task calls: create `0x60051d66`, sleep `0x60051a35`, wait `0x60036e23`, wake from a task `0x600519c5` (`0x600519fd` is the interrupt one), file remove `0x60635130`, card status `0x60635f50` (`& 0x4100 == 0x100` = ready), key state `0x60116927`.
- Picture memory pools: table `0x60537b94` {id, pool} x 90 (pool +8 base, +0xc size, +0x14 free, +0x18 total); get `0x603e86d4`, address `0x603e89c9`, free `0x603e87e0`. Pool 0 = 20 blocks of `0x1efa000` from `0xb0000000`.
- Sec 6 ext used: `0x61228400..0x61228c00`, `0x61228d40..0x61229000`, `0x61229e10..0x6122a000`, `0x61224d80..0x61224f00`, about 1 KB of the Section 1 extension. State: RAM `0xa2aea600` (80 B), ready byte `0xa2682cd9`; not in the image.

- Toggle SCP in ART: opens AND closes the menu on test16 (`camera-tested`, 2026-12-26); failed on test15 with the same Toggle SCP code; cause unexplained, see `v0.5.2_scp_art_close.md`.

## High Res Shot (`feature_high_res`, `--high-res`; `emulator-only`, detail in `high_res.md`)
- Shooting type: u32 `0x61fa7504`, 0 normal, 1 test, 2 / 3 One Touch WB (getter `0x6076a707`, setter `0x6076b2ff`, refused during a shot). `ca_get_key_state` `0x60cc5ddc`: event -> 1 while its button is held; key numbers in the event table `0x60f261ac` (Delete `0x0e`, SCP `0x15`, FN9 / FN10 `0x17` / `0x18`) (`emulator-only`).
- Sids: 775 High Res Shot (0 / 1), 759 its start delay in ms, 758 the stock High Res drive flag (stays 0), 87 = 12 / 13 marks our drive rows (values 36 / 37). Sid 875 = Live ND Shooting (0 / 1, `0xF5F1` idx 17). Property `0xF0C1` = High Res sequence.
- Sid 876 (dropped Add Effect, `0xF5F1` idx 16) = ND Number: 0 ND8, 2, 4; picker state `0x18a`, popup `0x79`. Sid 760 = Charge Time, ms between the frames: the burst waits it (stock, `0x602B53E6`, `0x602BB9A1`). Sid 759: 0 is 2 s, 1 is none, else ms. Values a setting takes: `{sid, 0x80, list, 0, bytes, 2}` at `0x604D2C78` (759). Page High Res Shot: rows `0x611A4D7C` / `0x611B1A14`, order `0x611376A8`, keys `0x61133744`, value column code `0x60E8194C`.
- Up / down of a picker is swapped for the settings in the list `0x61137DB4` (147 x u16).
- Setting rules (which values are grey, what a forced setting becomes): groups `{sid, 0xC80, rules, n, 0, 0}` from `0x60467058`, 186 x 20 B; rule `{conditions, n, map, n}`, condition `{u16 sid, u16 value, 0}`, first match counts (`0x602C2769`); what is looked at again after a write of a setting: `0x60468288`, 139 x `{sid, 0, list, n}`. UI value write `0x607F37E0`: a0 model, d0 sid, d1 kind (0 = set), a1 value.
- Grey menu rows: `0x60AD0C48`, 604 x `{sid, byte list, n}`; functions `0x60ACF8AC` (172), entered with `calls` (they make their own frame), 1 = grey. Tab titles of the Custom Menu: `0x6115FE54`, count at `0x60E08187`.
- Flash allowed = sid 1482 (property `0x83A1`), flash there = `0xC0F1`; both 1 = the take fires it (`0x602B36CD`). 1482 reads 0 in every silent drive mode in the emulator, but the user reports a flash working with High Res on the camera (`high_res.md`).
- Menu labels `{u32 value, u16 kind, u16 string, u32 text}`: kind 5 with string 1123 = own text; the picker copies such a text unchecked into 33 characters. Popup records `0x611BD50C` are copied by `feature_art_ux`: hand it new ones in `helpers["popup_extra"]`.
- Image processor: average of two 12-bit frames `0x60360237` (request, callback). Burst: end test `0x602B01BA`, wait for the sensor `0x602B0113`, sensor position `0x6011596A`.
- Property lookup `0x6005d922`: override table `0xA2707A88` (8 B an entry, index id >> 4: id, count, pointer), flag `0xA26FFA84`, stock table `0xA26FFA88`. Property writes (`0x6005eadd`) go through the same pointer.
- Drive list visibility: entry `{value, sid a, sid b}` in `0x61139F90` (20 x 12 B) and `0x60251F0C`; with a = 0 it is shown while sid b is not 0.
- GUI layers: buffer descriptors at `0x62469150` + 8 x layer (two each); layer 2 is 800 x 600, rows of 896 B.
- Raw frames of the 8-frame burst: group `0x4F00`, blocks 0..7 of pool 0. Merge output at bus `0xC8000000` lies in blocks 12..16 of that pool (free during the job on the E-P7; not checked on this camera).

## Assignable stills pickers (`--button-pickers`)

- Section 6 extension uses `0x6121ed00..0x6121f000` for dispatch and snapshot code and `0x6122b100..0x6122b400` for editor hooks. The latter range is otherwise available to the Section 6 gate pool.
- The optional picker state uses `P+256..271`. The active editor and original single-setting value occupy `P+256..259`. The twelve ART type values occupy `P+260..271`. The SD loader extends and zeros P when the picker module is selected.
