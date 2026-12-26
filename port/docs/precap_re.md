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
