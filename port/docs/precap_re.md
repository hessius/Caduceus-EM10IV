# `feature_precap` Phase 1 RE — E140 v1.1 (`Caduceus-EM10IV`)

Verified E140 v1.1 addresses, struct offsets, and UI/storage integration points for porting `feature_precap` from `Caduceus-EM10II` (`E120`).
All addresses below were verified via `python3 port/scripts/fw.py` disassembly/reads against E140 v1.1 (`main_base = 0x60020020`).

## 1. Space & Memory Budget
- **Code/Rodata (`Sec 1 ext` / `reloc1`):** `0x60210800..0x60220800` has **55,592 B free** (`8,232 B` used, high-water `0x60212ed8`). `feature_precap` (~16 KiB on E120) fits cleanly in `reloc1` with no section-gate changes.
- **Writable State:** `Sec 1 ext` must remain read-only at runtime. `precap_state` (`0x100 B`) + `precap_plan` (`4 B`) should be allocated via `MALLOC` (`0x60022782`) or placed in a verified free DRAM window (e.g. above `0x62AE80C0`), write-probed in `om-emu` before Phase 2 camera testing.

## 2. RTOS, Cache, Sync & Timer
| Symbol | E140 Address | Notes |
|---|---|---|
| `MALLOC` | `0x60022782` | `d0 size -> a0`; frame `4` |
| `FREE` | `0x600227B4` | `a0` |
| `CACHE_LOCK` | `0x6006A932` | `[d2], 8` |
| `DCACHE_FLUSH` | `0x60066593` | `[d2, d3], 16` |
| `CACHE_UNLOCK` | `0x6006A97B` | `[d2], 8` |
| `TASK_SLEEP` | `0x60051A35` | `[d2], 8` |
| `TASK_CREATE` | `0x60051D66` | `[d2, d3, a2, a3], 56` |
| `IRQ_OFF` | `0x60054D97` | `and 63487,psw; nop; retf [],0` |
| `IRQ_RESTORE` | `0x60054DC0` | `mov d0,psw; nop; nop; retf [],0` |
| `PSW_GET` | `0x60054DC7` | `mov psw,d0; retf [],0` |
| `CORE_ID` | `0x8050` | CPU core ID |
| `FW_TIMER_NOW` | `0x98900074` | Hardware timer register (`0x60055A6B`) |

## 3. Properties
| Symbol | E140 Address | Notes |
|---|---|---|
| `PROP_LOOKUP` | `0x6005D922` | `~prop_lookup` |
| `PROP_GETTER` | `0x6005E96F` | `d0 key, d1 index, a0 0 -> d0` |
| `PROP_SETTER` | `0x6005EA20` | `d0 key, d1 index, a0 handle, a1 val` |
| `FW_PROP_OVERRIDE_VALID` | `0xA26FFA84` | `u16` |
| `FW_PROP_TABLE` | `0xA26FFA88` | Base property table |
| `FW_PROP_OVERRIDE` | `0xA2707A88` | Override property table |

Verified prop keys used by take/drive/silent logic on E140:
- `0x8391` (`PRECAP_PROP_SEQ`), `0x85B1` (`PRECAP_PROP_H`), `0xF101` (`PRECAP_PROP_SILENT`), `0xF121` (`PRECAP_PROP_NR`), `0xA02A` (`PRECAP_PROP_TV`), `0x8441` (Anti-Shock), `0x53F1`.

## 4. `Base` Sequence (`SeqBase`) & Buffer Manager
| Symbol | E140 Address | Notes |
|---|---|---|
| `FW_SEQ_BASE` | `0x61FACD0C` | Singleton `Base*` (`0x330` = `816 B`, ctor `0x60928CDB` / `0x60928A44`) |
| `FW_SEQ_FLAGS` | `0x61FACD98` | `u32` flags (tested `0x6092D61D`, set `0x6093F88F`, ORed `0x6093F898`) |
| `FW_SEQ_KIND` | `0x61FACD9C` | `u16` seq kind (read `0x6092D629`, written `0x6093F8A9`) |
| `FW_SEQ_INFLIGHT` | `0x61FACD44` | `u32` inflight state (`0x6092D633`) |
| `FW_SHOOTING` | `0x61FACD10` | `u8` shooting flag (`0x60928F88`, `0x6092D29F`) |
| `FW_SEQ_ACTIVE_CNT` | `0x61FACDAC` | `u16` active count (`0x60949E7D`, `0x60948561`) |
| `FW_SEQ_BASE_VTABLE` | `0x60B2CE10` | 10 sequence vtables (`0x60B2CE10`, `0x60B2F4D0`, `0x60B3A79C`, `0x60B3CF50`, `0x60B40688`, `0x60B42E54`, `0x60B45994`, `0x60B48A94`, `0x60B4B26C`, `0x60B4F828`) |
| `SEQ_PAINT_BLACK` | `0x6094145E` | `endPaintBlack` |
| `SEQ_DISCARD` | `0x6094C79D` | Calls `0x6082853B` (`takeDoneNonRecordBuffer`) |
| `SEQ_RECORD` | `0x6094C7C0` | Calls `0x608285CC` (`takeDoneStillBuffer`) |
| `SEQ_START_RECVIEW` | `0x6094B1BF` | `startRecView` |
| `SEQ_FINISH_RECVIEW` | `0x6092D487` | `finishRecViewForBase` |
| `SEQ_REC_DISCARD_HELPER` | `0x6092D2EA` | Clears `+0x1E4` / `+0x200`, calls `0x609485D5` |

Shared vtable slots across all 10 `Base` sequence vtables:
- `+0x90` (`0x60B2CEA0` -> `0x6092C598`): calls `0x60948552` -> `0x6094848D` (`TAKEPIC_CONTINUE_send`, `SEQ_RECORD`)
- `+0x94` (`0x60B2CEA4` -> `0x6092C7D2`): take end/cleanup path (`0x609475FC`, `0x60961D23`)
- `+0xD4` (`0x60B2CEE4` -> `0x6092D487`): `finishRecViewForBase`
- `+0x1128` (`0x60B2DF38` -> `0x6094845E`), `+0x112C` (`0x60B2DF3C` -> `0x60948CAA`), `+0x1130` (`0x60B2DF40` -> `0x60948E53`), `+0x1134` (`0x60B2DF44` -> `0x609491CE`), `+0x1138` (`0x60B2DF48` -> `0x60949285`), `+0x1150` (`0x60B2DF60` -> `0x6094B23A`).

`Base` & Buffer Manager (`mgr`) struct offsets (note several shifted vs E120):
- `Base + 0x1C4`: flags (`0x60940D13` clears bits)
- `Base + 0x1CC`: `u16` pending/inflight frame count (`0x6094C7AF` / `0x6094C7D2`)
- `Base + 0x248`: `mgr` (`0x60828235`, `0x60828272`, `0x6082853B`, `0x608285CC`, `0x60828031`)
- `Base + 0x250`: current frame/head
- `Base + 0x260`: paint-black object (`0x609414A4` -> `0x6082C1AB`)
- `Base + 0x2A0` (E120 `+0x284`): disp/buffer wrapper -> `+0xB8` -> `+0xCC` -> `+0x11C` (`0x60884AFB`)
- `Base + 0x2A8`, `+0x2B4`, `+0x2BC` (take handle), `+0x2C4`
- `MGR_LIST1_HEAD = 0x118` (`0x608288BD`)
- `HEAD_NEXT_ARR = 0x14` (`+0x18` for list 1, `0x6082AAEE`), `HEAD_PREV_ARR = 0x24` (`0x6082AAF6`), `HEAD_PIC = 0x38` (`0x6082AAE8`)
- `PIC_HANDLE = 0xC` (`0x6082AA73`), `PIC_USED = 0x10` (`0x6082AB0D`)

## 5. Keys & Input Injection
| Symbol | E140 Address | Notes |
|---|---|---|
| `KEY_INJECT` | `0x60116CAA` | Routes `d0` key event through `0x600459C2` -> `0x602D7BFE` -> queue `0x60040CBA` (`0x600514B6`) |
| `KEY_DISPATCH` | `0x60116927` | Shutter/key dispatch |
| `KEY_HANDLER` | `0x60117241` | Handles `0x02000100`/`01` (half) and `0x02010100`/`01` (full) |
| `FW_KEY_STATE0` | `0xA272BD30` | `u8` full shutter state (`1`=down, `0`=up) |
| `FW_KEY_STATE1` | `0xA272BD31` | `u8` half shutter state (`1`=down, `0`=up) |
| `FW_KEY_SHADOW1` | `0xA272BD32` | `u8` key shadow/init flag |

## 6. `TAKE` State, Handles & Pools
| Symbol | E140 Address | Notes |
|---|---|---|
| `FW_TAKE_STATE` | `0x62234E80` | `u16` current state (`0x62234E82` next, `0x62234E88` prev) |
| `FW_TAKE_STATE_TABLE` | `0x60439B30` | `20 B` records, states `0x02..0x22` |
| `FW_TAKE_HIST_IDX` | `0x622351D8` | `u32` (`& 1023`), writer `0x6020B6C3` |
| `FW_TAKE_HIST_CNT` | `0x622351DC` | `u16` (capped at `1024`) |
| `FW_TAKE_HIST_BUF` | `0x622351DE` | Ring buffer (`4 B` entries) |
| `FW_TAKE_HANDLES` | `0x6223D038` | `26 x 24 B` (`1..25` valid, bit 2 = active) |
| `TAKE_FREE` | `0x602AA699` | Frees handle `1..25` under sem `0x600409F8` |
| `FW_TAKE_DRIVE` | `0x6223D974` | `u8` (`3` = `PRECAP_DRIVE_H`) |
| `FW_TAKE_SHOCK` | `0x6223DAE8` | `u8` (`2` = `PRECAP_SHOCK_SILENT`) |
| `take_seq_cont_mode` | `0x6223D97D` | `u8` |
| `take_seq_abort_word` | `0x6223E1F8` | `u16` (bit 0 = release let go, `0x602AB81C`) |
| `pool_base_table` | `0x60026764` | `[0xA1BCE7C0, 0xA1F8D800, 0xA1DD8D40, 0xA27F3500]` |
| `pool_count_table` | `0x60026774` | `[0xB2, 0x15, 0x2B, 0x64]` |
| `pool_blk_size_table` | `0x600267A4` | `[0xC0, 0x840, 0x4040, 0xC0]` |
| Pool bitmaps | `0x60026784` | `[0xA2728F9C, 0xA2729100, 0xA272912A, 0xA2729180]` |

Verified E140 `TAKE` state IDs (`0x60439B30`):
- `RdyTrig2Wait = 0x05`, `Standby = 0x0B`, `StlTake = 0x0E`, `HsContTake = 0x19`, `HsContWait = 0x1A`, `HsContRdy = 0x1B`, `HsContEnd = 0x1C`.

## 7. UI / LV Sign & Button Function Integration
- **Button Toggle:** `feature_btn_fn` (`port/patches/feature_btn_fn/patch.py`) already owns Button Function rows (`47, 48, 49, 572 Delete, 573 SCP`) and custom `ACTIONS` (`0x7C01..0x7C09`). `precap` can register its toggle action cleanly there.
- **LV Sign:** `feature_border` (`port/patches/feature_border/patch.py`) already provides camera-tested LV Widget 29 / `osd_icon_draw_hook` hooks (`LV_BDR_BUILD_SITE = 0x60E2755C`, `LV_BDR_BIND_SITE = 0x60D9A1B6`, `LV_BDR_DRAW_SITE = 0x60D058A0`, `GUI_SET_ICON = 0x60E77623`, `WIDGET_SET_IMAGE_PTR = 0x60D444DE`), which `feature_lens_corr` already shares for its LV sign.

## 8. How Silent Sequential H really delivers frames (0.7.0I)

Read from the E140 disassembly and run as stock MN10300 code in om-emu on made-up objects
(`verify_precap_silent_emu.mjs`): **emulator-only**. Not yet camera-tested.

- `JudgeSeqAtt` `0x6092E081` gives `FW_SEQ_FLAGS = 0x10001` in Silent Sequential H (`0x1` = continuous,
  `0x10000` = "Silent H/L": sid 1493 = 2, sid 764 = 1, sid 1158 = 0). Older tests used flags = 0, so they missed this path.
- Each frame arrives as `TakePicContinueReq` `0x6094E7A6` (take handle at `msg+0x1C`). It calls
  `addTakeHandleTakedPic` `0x60827B20`, which makes a TakeBuff directly in state 5 (TAKED_PIC), then stores it in `seq+0x250`
  and calls `sendRecordForContinuous` `0x6094870E`. With `0x10000` set, that function sends `seq+0x250`; it does not take a frame off a list.
- These frames are **never** on the "taking" list `mgr+0x118`.
- TakeBuff: handle `+0xC`, state `+0x38` (low nibble), manager `+0x44`.
- To drop a frame unsaved: `takeFreeStillBuffer` `0x6082864B` (`a0` = mgr, `a1` = buf; frame 32). Stock does the same at `0x60932C3A`.

**Why 0.7.0H saved everything:** it looked for the first frame on `mgr+0x118`, found nothing, reported error 10 and switched
itself off, so every later frame went the stock way to the card. A second weak spot had the same effect: if the unproven
drive/shutter bytes `0x6223D974` / `0x6223DAE8` were not 3 / 2, the hold was skipped without an error. The camera report fits both;
which one happened on the camera is a guess. Its save step was also wrong for this path (it would have sent the newest frame repeatedly).

**0.7.0I:** own list of held TakeBuffs (pointer + handle, up to 5 kept). Hold = run the stock handler with the RecordController hidden,
then remember `seq+0x250`. Full press = set `seq+0x250` to each held frame, oldest first, and call `0x6094870E`. Let go = `0x6082864B`.
The drive/shutter bytes, pool counters and TAKE-state error checks from the E120 port are gone.

## 9. Letting go of a half-press locked the buttons (fixed in 0.7.0J)

User report (camera; the build was not named, most likely 0.7.0I): shooting seemed to work well, but after a half-press was let go without a
full press, Play and MENU did nothing. Live view kept updating. Switching off and on cured it.

**Cause (analysis, fits the report):** the sequencer keeps the last key event in `0x61FACDC0` (2 = half off, 8 = full off).
Stock always sends full off `0x02010101`, then half off `0x02010100` (`0x601172C6`). On 0.7.0I the real half off went out
first and our own full off about 10 ms later, so the last event was "full off" and the camera took the route
"-- HALF(2OFF)" (`0x60943A35`): it believed the button was still half-pressed.

**Fix:** hook `0x60116CAA` (key event sender, 6 bytes, resumes at `0x60116CB0`). When a half off passes while our simulated
full press is active, `precap_half_up()` sends the full off first. All other key events pass unchanged.
The user confirmed on the camera (2026-12-26) that 0.7.0J works. Emulator-only: event order checked in `verify_precap_silent_emu.mjs`, button state and playback in `verify_precap_emu.mjs`.

**Emulator trap:** the UI drains its queue `0x60040CBA` after each event (`0x602D77B3`) into a 300-entry ring
(`0x6224CBA0` read, `CBA4` write, `CBA8` base = `0x6224CBB0`, `CBAC` size, `CBAE` count), set up by `0x602D80C7`.
om-emu skips that set-up, so the size is 0 and the second of two quick events is lost. That does not show how the camera
behaves. The test fills in the ring the way `0x602D80C7` does.

## 10. Frame counts (0.7.0K)

The user saw about 5 frames from before and 6 after on 0.7.0J (camera) and asked for about two thirds from before.

- `PRECAP_N` = 7 frames kept from before. `PRECAP_AFTER` = 4: once the full press is let go, saving stops when 4 frames from the
  press on are saved. While the button is held, everything is saved. Emulator-only.
- Later frames still come out of the camera's pipeline. They are dropped with `0x6082864B`, as after a cancelled half-press.
  `seq+0x250` is then 0, so the frame-done handlers run with the RecordController hidden.
- **How many fit (analysis, values read in om-emu):** picture buffers come from pools, table `0x60537B94` (90 x {id, object*}).
  Object: `+8` base, `+0xC` size, `+0x14` free (u16), `+0x18` total (u16). Allocate = `0x603E86D4` / `0x603EA1A3`.
  Pool 0 (full-size stills) = 20 buffers of 32.5 MB. There are 25 take handles. The pool id of a frame is at take handle `+2`.
  That Silent Sequential H uses pool 0 is a guess.
- The hold list stops growing when no take handle is free or fewer than 3 buffers are left in the frame's own pool.

**0.7.0L:** the user counted 6 before and 5 after (camera; build not named, most likely 0.7.0K, which is set to 7 + 4) and asked
for 10 and 5. So one held frame probably looks like "after" to the user (guess). `PRECAP_N` = 11 and `PRECAP_AFTER` = 4 should
then look like 10 + 5. Up to 12 frames are in the list for a moment; list size raised from 8 to 12. Emulator-only.

**Result (camera, 0.7.0L, 2026-12-26):** 9 before and 6 after, accepted by the user. v0.7.0 uses the same numbers and adds back
`--sharp-off` and `--ir-swap`, which the pre-capture test builds had left out.

## 11. Live view stalled with a look on (0.7.0, fixed in 0.7.1)

User report (camera, 0.7.0, 2026-12-26): with a look on (Velvia 50) and Pre-Capture on, a half-press stalled live view after about 1 second.

**Cause (analysis, reproduced in the emulator with the camera's own allocator):** `0x603E92E2` sets the still memory mode
(`0xA269FC78`: 0 normal, 1 ART, 2 high ISO). Table `0x60537B8C` = {0, 9, 3} buffers of the full-size pool are then set aside: bits in
pool object `+0x58` (6 words), used bits in `+0x40`. The free count `+0x14` does **not** go down. The allocator refuses to hand
out buffers that are set aside (`0x603EAE34`). So with a look only 11 of 20 are usable, and Pre-Capture held up to 11.

**Fix:** `precap_pool_free()` takes the unused set-aside buffers off the free count and the list shrinks until 3 are left.
Emulator-only: with two frames under way, 0.7.0 runs out after 9 frames in ART mode; 0.7.1 holds 6 there and never runs out in 40
frames. Normal and high ISO still hold 11.
**Result (camera, 0.7.1, 2026-12-26):** the user confirms that the problem is solved.

## 12. Pro Capture High / Low, drive modes 38 / 39, Zero Lag (0.8.0)

Everything here is `emulator-only` or `analysis/guess`, except that High takes pictures with both methods on the camera
(`camera-tested` 2026-12-27, counts in [v0.8.0-test_checklist.md](v0.8.0-test_checklist.md)); Low and letting go are still open. Idea and names from the E-P7's `patches/pro_capture`; every
address was found again in the E140 image. Tests: `verify_pro_capture_emu.mjs`.

- **Drive modes.** Column 9 of a drive row is sid 1158 (property `0x53F1`). The MySet drive tables (rows `0x604B2FFC`, values `0x604B09C4`)
  hold rows 38 / 39 = Silent Sequential H / L with sid 1158 = 1, in the wanted order. The camera's own descriptors `0x604CEED4` / `0x604CEEE8`
  now point there (without the last row, 36). Show tables `0x6113A05C` / `0x60251FD8`: third sid (1195 / 1199, stored 0) removed.
- **Icons.** The shooting screens' drive icon lists end at value 35, so 38 / 39 fell back to "single". Six lists copied to the Sec 1 extension
  with bitmaps 6374 / 6375 added.
- **Who takes the pictures.** sid 1158 = 1 selects the stock "Zero Lag" sequence (`JudgeSeqAtt` flag `0x20000`). All reads of it in the shooting
  code (12 x `sid_get`, 3 x property, 1 x camera app) go to `pc_zl_*`, which return the byte `0xA27948FF`: 0 = plain silent sequential, held by
  our engine (flag `0x10000`, as in 0.7.1); 1 = the camera's own sequence. That byte is 1 only with Zero Lag on and High / Low active.
- **Silent rules.** Five rule conditions "sid 1158 = 0 and silent" became "silent", so the limits of the silent modes hold in 38 / 39 too.
- **Low.** Runs in the Cont states (StlTake 14, ContAf.., ContWait, ContEnd 24), not HsCont. Max fps lookup `0x602B52D2` gives 5.0 (stock L Silent
  6.3, H Silent 15). Whether Low frames reach `TakePicContinueReq` as High frames do follows from the same `JudgeSeqAtt` flags; not seen on a camera.
- **Zero Lag High.** The HsCont states have no entry for take command 20 (the full press), as on the E-P7, where nothing was saved without a fix. With it, 12 pictures were saved (`camera-tested`).
  Hook in the command search `0x60298A4D` -> handler `0x602B2411`, only while a Zero Lag burst is buffering. Stock Zero Lag speeds: L 5.0, H 11.0 fps.
- **Start.** The engine's task starts from the live-view sign builder when the drive mode asks for it, also after switching on.
- **State bytes** (`0xA27948xx`): F3 High Res Shot's mode (0 High Res, else the ND frames), F4 u32 its block ([high_res.md](high_res.md)), F8 u16 live-view width, FC badge (1 ready, 2 waiting, 3 error, 4 Zero Lag), FD Low, FE Zero Lag chosen, FF Zero Lag now.
  A search of the stock image finds no direct address in `0xA2794800..0xA27948FF`; its nearest static objects start at `0xA2794940` (analysis).
- **Badge.** Ring around the stock focus mark (widget `0xD3`, 24 x 24 at width - 28, 13). Without a border the redraw tag now carries the badge state and the
  lens sign, so every change redraws. With a border preview on, a change of colour may show only at the next redraw. The old error colour `0x7C`
  was dark grey; now `0x51`, red.
