# USB charging phase 2: camera results and work order

## Camera results, `v0.0.0-autotest1` (Jesper, 2026-12-26)
Log: `test_logs/usbchg_autotest1.txt`. Rows below are `camera-tested` readings; their meaning is `analysis/guess` where marked.

| State | permission / charge state / source | 0x14 | 0x15 | 0x3E | 0x3F | 0x3B | 0x39 | 0x3C | 0x4D |
|---|---|---|---|---|---|---|---|---|---|
| On, no cable | 0 / 2 / 0 (4 once a cable has been in) | 0 | 0 | 0 | 0x1DC | 0x550 | 0x1000 | 0x3A3 | 0x0405 |
| On, cable in, USB screen | 0 / 2 / 4 | 0 | 0 | 0 | 0x1DC | 0x550 | 0x1000 | 0x3A3 | 0x4A25 |
| Off, stock charging | 1 / 3 / 4 | 0x320 (800 mA) | 0x2098 (8344 mV) | 0x1780 (6016 mV) | 0x550 (1360 mA) | 0x550 | 0x1000 | 0x383 | 0x4625 |

- **The driver reading in the findings is confirmed:** charger answers with the camera on, and the stock limits are the ones expected.
- **The tick runs with the camera on** (`en` was 1 in every sample) and is 1 s (10 ticks = 10 s). Stock time limits are therefore seconds.
- **Switching on stops charging:** permission went 1 -> 0 and the charge current 800 mA -> 0 within one sample.
- **Any cable takes away live view, the wall adapter too:** the USB menu appears and live view returns on unplug. Charging during live view
  therefore needs a second change.
- **Freeze timeout:** Control0 bit 7 read 0, which the ISL9238C datasheet calls "timeout enabled": charging ends after 175 s without a write to
  0x14 or 0x15. The stock state machine writes 0x14 every tick. Effect on this camera not tested.
- 0x4D bit 14 (adapter present) followed the cable. Bits 7:5 read "boost" both while charging and with the camera on and a cable in, so the
  converter may be active then. The state bits 11:8 don't fit the ISL9238C table, so the exact chip is still uncertain. Whether USB supplies any of
  the camera's own power is **not known**.
- **The "computer" cable carried no data:** source type was 4 with the Mac too, and Storage and MTP hung at "Ett ögonblick". Storage and MTP detection by
  the logger did hold back card writes (`db` = 0xE6) and the rows were written after unplugging. A real mount is untested.
- Battery level read 100 throughout, so full detection and drain are untested.

## Work order
Rules: everything under "Rules" in `usb_charging_work_order.md`, except rule 3, which is replaced by the limits below.
Two separate build options, both off by default. Build on `agy/combined-test1` in a new branch. No flashing, no release, no change to v0.5.2 branches.

**A. `--usb-live`: keep live view with a wall adapter plugged in.**
Trace how the app goes from cable insertion to the USB menu (leads: `EV_USB_CONNECTED`, `APPEVENT_CAMST_USBCONNECT`, `0x60cd62e0`
`startCheckUsbSelectSeting`). Skip the menu **only for source type 4**; a data connection must behave exactly as stock. Never fake "no cable" at
`0x60116927`, because the charging code needs it. Cover power-on with the adapter in, plugging in while on, unplugging and power-off.

**B. `--usb-charge-on`: charge while on.**
1. Active only when source type is 4, the file `EM10MOD/USBCHG.ON` was on the card at start-up, and the camera is in normal shooting or on the USB screen.
2. Start and stop only through the stock routines (`0x602f5d1f` / `0x602f5d85` or the layer above). The stock state machine stays in charge.
   Never write a charger register directly, and never change a stock current, voltage, time or temperature limit.
3. Stop on: unplug, charge state "full", "temperature" or "error", camera heat warning, movie recording, sleep, power-off, firmware update, and the start of any
   USB data session. Don't restart after full, error or temperature until the cable has been unplugged.
4. The state machine is paused around focusing and shooting (`0xa2715d1e` = 0). Show how long it can stay paused; if longer than 30 s, stop charging first.
5. Switching off with the cable in must hand over to stock charging as before. Show the order of stop, shutdown and stock start.
6. Work out what starting a charge does to the battery level reading and low-battery shutdown. A low battery must still shut down safely.
7. Keep the logger in the build, and add the reason for each start and stop to its rows.

**Tests:** options off byte-identical; each stop condition exercised in om-emu by poking its input; the usual audits; one full regression.
**Stop and report** if a stop condition can't be implemented, a stock limit would have to change, or A can't tell a wall adapter from a computer in time.
Deliver code, tests, a write-up in this file and a camera test sheet. Claude reviews before an image is handed over.
**First camera test:** attended, about 10 minutes, battery at 50-80 %, stock battery and adapter, hand check for heat, unplug at anything unexpected.

---

## Phase 2 tracing (parts A and B)

All addresses below are E140 v1.1 runtime addresses verified with `fw.py dis`/`func`/`xref`/`read`. Every static finding is `analysis/guess` unless explicitly tagged `camera-tested` or `emulator-only` (`AGENTS.md` Rule 9).

### 1. Part A (`--usb-live`): cable insertion to USB menu & source-type detection

#### 1.1 Hardware cable key -> HFW -> CA app USB menu (`analysis/guess`)

| Stage | Address / Symbol | Mechanism |
|---|---|---|
| Raw cable key | `0x02020400` (`0x400` at `0x60116927`, polled via `0x6030b0f9(0x02020400)`) | `0` = cable present, `1` = no cable (`camera-tested` in `usbchg_autotest1.txt` for `0x60116927(0x400)`). |
| Plug-in while on (key listener 1) | `OlyHfwSystemEventForwarding`: filter `0x6081e674` (`0x6081e6f2` accepts `0x02020400`) -> handler `0x6081e722` -> `0x6081f10f` | On `0x02020400`: if `0x6030b0f9(0x02020400) == 0` (cable in), calls `0x602f5ea0()` (`0x60060aa5()` -> `0x60023639()` -> writes `0xa2715d04`); if bit `0x100` clear (not source 1/3/4), calls `0x60769ca9(1)` (`0x61fa72ec = 1`). Returns `0` (not consumed). |
| Plug-in while on (key listener 2) | `OlyHfwDevPower`: filter `0x6076ee40` (`0x6076ee5b`) -> handler `0x6076eed7` -> `0x6076f0ef` | Calls `0x6076ee8c()` (`0x61fa764c == 0 && 0x6030b0f9(0x02020400) == 0`). If `1` (cable in) -> `0x6076f100` calls `0x6081f1a5(sysEvtFwd, d0=7, d1=0)` (**HFW event `7`** = `OLY_USB_CONNECTED`). If `0` (unplug) -> `0x6076f10b` calls `0x6081f1a5(sysEvtFwd, d0=8, d1=0)` (**HFW event `8`** = `OLY_USB_DISCONNECTED`). |
| Power-on with cable already in (event path) | `0x6081e49a` (`0x6081e50d`) -> `0x6076f17e(1)` -> `0x6081e612` calls `0x6076f130` -> posts `0x02000400` -> `0x6076f0a1` | `0x6076f0a1` calls `0x6076edf1()` (stub returning `0`), branches to `0x6076f100` -> emits the same HFW event `7` (`OLY_USB_CONNECTED`). Note: **`0x602f5ea0()` / `0x60060aa5()` is NOT called on this boot path before `0x6076f100`**. |
| Power-on with cable already in (boot-mode poll) | `0x60cd5948` (`0x60cd5a59`), `0x60cd5cc5`, `0x60cd5d93`; Play init `0x60cd6d23` | Directly poll `0x60cc9e20(0)` (`isUsbConnected`) -> `SystemControl::getUsbState()` (`0x607afbee` -> `0x60771a71` -> `0x6076eeb1` -> `0x6076ee8c`). If `1`, sets boot mode `0x6233a26c = 16` (`0x60cd5a62`) or `4` (`0x60cd5cd2`/`0x60cd5d9f`) without calling `0x60060aa5()`. |
| CA event translation | Table `0x60f5bf2c`/`0x60f5ecb8` (`0x60f5b0aa` `"OLY_USB_CONNECTED"`, `0x60f5b0bc` `"OLY_USB_DISCONNECTED"`) | HFW event `7` -> CA event **`0x01060000`** (`OLY_USB_CONNECTED`); HFW event `8` -> CA event **`0x01060001`** (`OLY_USB_DISCONNECTED`). |
| CA SubApp handlers for `0x01060000` | Shoot `0x60cd8bd6` (tables `0x60f45418`, `0x60f56c28`, `0x60f6aad4`); Play `0x60cd7107`; PlayHdmi `0x60cd7c9e` | Call `setSubAppChgReqInfo(a2, 35)` (`0x60cd28fa`, `35` = `SubAppStatePc`). Its guard `0x60cd2942` (`0x60cd2a1e..0x60cd2a7c`) calls `0x60cc9e20(0)` and rejects entering states `35..41` if `0`. |
| USB menu entry | `startCheckUsbSelectSeting` (`0x60cd62d9`, tables `0x60f3fe84..` and `0x60f7d3f0..` on `0x04000017..0x0400001a`) | Enters `SubAppStatePc` (`0x6000`), disconnects DevLink (`0x60ccca2c`), opens the "Spara / MTP / Sluta" UI (`0x60cd634a` `checkUsbSelectSeting` -> `0x60cd6441` `startPc` / `0x60cd6562` `startWaitUsbDisconnect`). |
| Unplug while on | `0x02020400` (`0 -> 1`) -> `0x6076f0ef` -> `0x6081f1a5(8)` -> CA `0x01060001` | In `SubAppStatePc`: `0x60cd6209` (`UsbDisconnectSubAppStatePc`, table `0x60f3ee88`) calls `0x60ccca2c` and returns to previous mode (`0x60cd28fa(a2, 8)`). In `SubAppStateCharge`: `0x60cf0b4c` (`0x60f3e0ec`) stops charging and calls `0x60cd60a6`. |
| Power-off with cable in | `executePowerOffSubAppStateMisc` (`0x60cef2eb`, at `0x60cef4c5` and `0x60cef56d`) | Passes `d0 = d2` where `d2 = 0` (`0x60cef318: clr d2`) to `0x60cc9e20(0)` (same arg `0` as UI/boot; arg `1` would additionally reject when `0x60cd1dcb()`, `0x61fb0d04`, or `isIcRecorderConnected()` is `1`). If `0x60cc9e20(0) == 1` and `0x61fb072c != 2`, calls `0x60cd5ffb` (`0x60cd6050` for Easy Trans `0x0b000007`) and enters `SubAppStateCharge` (`8205` / `0x200d`). |
| Parallel direct `0x02020400` listener (`CmpSqp`) | `APPEVENT_CAMST_USBCONNECT` (`0x609340e0..0x60934460`, 17 handlers; movie path `0x609570e7`) | Listens to raw key `0x02020400` directly (independent of `0x01060000` / `SubAppStatePc`): in movie recording (`0x609570e7`), cable insertion posts `evTraCmpMov_RECORDINGtoEND` (`0x620000` at `0x60957154`), stopping recording! In still shooting (`0x609340e0..`), dispatches vtable `+5056..` with `0x02020400`. |

#### 1.2 Can Part A tell a wall adapter (source type 4) from a computer before the USB menu appears?

- **How source type is detected (`analysis/guess`):** `0x60060aa5` checks `0x60116927(0x400)` (if non-zero -> stores `0` to `0xa2715d04`). If `0` (cable present), it calls `0x60023639` (`usb_charger_check`, debug string `0x60f0cc5c`), then maps the result via `0x60060ada` into `*(u16*)0xa2715d04`:
  - `0x60023639`:
    1. If `*(u8*)0x623392a8 != 0` (`0x60023610(0)`), returns cached `*(u32*)0x623392ac`.
    2. If `*(u16*)0x6233921c != 0` (`0x60023607()`, USB device IP active), refuses to touch the PHY and returns `1`.
    3. Otherwise powers on the DC13 USB PHY (`0x600710a8`), calls `0x60023710`, powers PHY off, caches result in `0x623392ac`, sets `*(u8*)0x623392a8 = 1`.
  - `0x60023710` (two-step PHY probe; register names from debug dump `0x60c5a59a..0x60c5a5df` -> `0x60f0d644..0x60f0d6a7`):
    1. Writes `0x220` to `0x98f20040` (`USBTOP_PHY_BATTERY_CHARGING`), polls bit 0 every 50 ms up to **700 ms**. If bit 0 stays 1 for 700 ms (DCD timeout), waits 30 ms, writes `0x200`, returns **`1`** (`0x60060ada(1)` -> **source type `3`**).
    2. If bit 0 clears within 700 ms, waits 30 ms, writes `0x200` to `0x98f20040`, writes `0x301` to `0x98f20044` (`USBTOP_PHY_BYPASS_MODE`), waits 5 ms, reads `0x98f20038` (`USBTOP_MAC_IF`), clears `0x98f20044`: bit 16 set -> returns **`3`** (`0x60060ada(3)` -> **source type `4`**); bit 16 clear -> returns **`0`** (`0x60060ada(0)` -> **source type `2`**).
  - Note: `0x60023710` can only return `0`, `1`, or `3` — it **never** returns `2` (even though `0x60060ada` has a `cmp 2 -> 2` branch).
- **Why `0xa2715d04` stayed `4` after unplugging (`camera-tested` symptom; `analysis/guess` root cause):**
  - `0xa2715d04` is written only by boot init `0x600609cf` (to `0`) and `0x60060ac2` inside `0x60060aa5`.
  - Unplugging triggers key-edge callback `0x60c59bd3` (registered via `0x60c59c1c -> 0x60116cff(0x400, 2, 0x60c59bd3)`), which clears the 3-byte PHY cache `0x623392a8[0..2] = 0`, **not** `0xa2715d04`. Nothing calls `0x60060aa5` on unplug, so `0xa2715d04` remains stale `4` until the next `0x60060aa5` call.
- **Can Part A distinguish a wall adapter from a computer *before* the USB menu appears? — PARTIALLY / UNPROVEN FOR CDP PORTS (`analysis/guess`, medium confidence):**
  - **Timing: YES** — `0x60060aa5()` (`0x602f5ea0()`) can be called synchronously *before* the USB menu opens (USB IP `0x6233921c` is still `0` until `startPc` `0x60cd6441`, and `0x60c59bd3` clears the PHY cache `0x623392a8` on every unplug). Reading cached `0xa2715d04` alone is **not** valid (stale `4` after unplug, and `0` on power-on with cable in before `0x60060aa5` runs).
  - **Electrical / port-type discrimination: CAVEAT / RISK.**
    1. A **charge-only cable into a Mac** gave `src = 4` (`camera-tested`), almost certainly because the cable shorts D+/D− internally (electrically identical to a BC1.2 DCP; such a cable cannot carry USB data anyway — Spara and MTP hung).
    2. A **real data cable into a computer** has **not** been `camera-tested` yet. Because `0x60023710` performs only a single 1-bit check after DCD (`0x98f20044 = 0x301` -> `0x98f20038` bit 16) and never emits a separate CDP value (`2`), we cannot prove statically whether a **BC1.2 CDP computer port** (common on Macs/PCs/hubs) returns `0` (`src = 2`) or `3` (`src = 4`). If a computer CDP returns `src = 4`, skipping the USB menu for `src == 4` would block USB data on that port! (No USB enumeration runs before the user picks Storage/MTP in `startPc`, so there is no host-enumeration signal before the USB menu.)

---

### 2. Part B (`--usb-charge-on`): stock start/stop layers (`analysis/guess`)

| Layer | Start / Stop | Exact behavior besides toggling `0xa2715d00` | Safe on a running camera? |
|---|---|---|---|
| L1 (BCHK, Sec 0) | `0x60060a0c(1)` / `0x60060a0c(0)` | **Start (`1`)**: if `0xa2715d00 != 1`, sets `0xa2715d00 = 1` and clears stop-pending flag `0xa2715d13 = 0` (`0x600608ea(0)`). Nothing else (no shutdown, no power-mode change, no I2C).<br>**Stop (`0`)**: calls `0x6005f745(0)` (**sets prop `4978` = `0` and `*(u16*)0xa2715cc2 = 0`!**), `0x6005fbb0(0)` (`0xa2715cc0 = 0`), `0x60060966()` (snapshots USB key -> `0xa2715d15`, `chg==4` -> `0xa2715d16`), sets `0xa2715d13 = 1`, `0xa2715d00 = 0`, then **blocks up to 1.5 s (`15 × 100 ms`)** polling `0xa2715d13 == 0` (`0x600608e1`). | Start: **YES** (clean).<br>Stop: **DO NOT call from `BCHK_MAIN` itself** (self-wait 1.5 s timeout because only `BCHK_MAIN`'s `0x600607fd` clears `0xa2715d13`); also check impact of `0x6005f745(0)` clearing `0xa2715cc2 = 0` (section 4 below). |
| L2 (API wrap, Sec 2) | `0x602f5d1f()` / `0x602f5d85()` | Wraps `0x60060a0c(1)` / `(0)` with API trace logging (`0x602cff58`, `0x602d0370`, `0x602d03d3`, `0x602cffec`, `0x602d007f`). | Same as L1. |
| L3 (`OlyHfwDevPower`, Sec 5) | `0x6076f184()` / `0x6076f1ac()` | **Start (`0x6076f184`)** calls `0x602f5d1f()`, then **calls `0x6081cbb0(0x622d4cc4, 1)`**, which disables **both `PWROFF TIMER(0)` (`0x6081ca1e`) and `SLEEP TIMER(0)` (`0x6081ca43`)** via `0x603062d4`! **Stop (`0x6076f1ac`)** does **not** restore those timers. | **NO (side effect):** disables auto-sleep and auto-power-off and never re-enables them on stop. |
| L4 (`PowerSupplyControl`, Sec 5) | `0x607b3f46()` (`+0x24`) / `0x607b4009()` (`+0x28`) | HFW trace wrapper around L3 (`0x6076f184` / `0x6076f1ac`). | Same side effect as L3. |
| L5 (`SubAppStateCharge`, Sec 6) | `0x60cd5ffb` + `0x60cf0763` / `0x60cf0aef` + `0x60cd60a6` | `0x60cd5ffb` calls `SystemControl::shutDownBeforeChargeStart(1,1)` (`0x607b20fd` -> `0x60772b5b` -> `0x607a94e2`) and `MediaControl::changeMediaAutoMount(0)` (unmounts SD). `0x60cf0763` waits for BLE then calls L4 `0x607b3f46`. | **NO (destructive):** shuts down camera subsystems and unmounts SD card. |

---

### 3. Part B.4: `0xa2715d1e = 0` pause around focusing and shooting (`analysis/guess`)

#### 3.1 Exhaustive writers of `0xa2715d1e`

`xref 0xa2715d1e` finds only two references in the entire firmware: the byte store `0x6006136b` inside `0x60061369(u8 en)` and the read `0x60061428` inside the 1 s `BCHK_MAIN` tick (`0x60061426`). `xref 0x60061369` finds **exactly 7 call sites**:

| Caller | Value | Context |
|---|---|---|
| `0x6006141e` (in `0x6006140d`) | `1` | Boot / BCHK msg `8` init. |
| `0x600611a0` (in `BCHK_MAIN` queue loop) | `1` / `0` | BCHK msg `6` -> `1` (standby resume `0x6143cc85`); BCHK msg `7` -> `0` (full power-off `0x60061398` at `0x6006139e`, firmware update `0x602d8f8b` at `0x602d905f`, standby enter `0x6143cb37`). All other non-debug senders to queue `0x60040cc2` were checked and do not send msg `7`. |
| `0x602bdb14` (`RdyFcsRdy1`, state 2) | `0` | Start of initial half-press AF/AE preparation. |
| `0x602bdda8` (in `0x602bdd8f`, `RdyFcsRdy1`) | `1` | End of `RdyFcsRdy1` prep (triggered on sequencer mask `0x14` = `0x04 \| 0x10`, cleared by `0x602bdc85` and `0x602bdd6d`). |
| `0x602ace0f` (`StlTake`, state 14) | `0` | Start of still exposure **only when `Tv >= 0` (shutter speed `<= 1.0 s`)** — see below. |
| `0x602ada55` (in `0x602ada1e`, `StlTake`) | `1` | End of still exposure/shutter (mask `0x12000`), **before** dark-frame NR starts (`0x602ada6c`), when mechanical shutter (`0x6223d972 == 0`) or final silent frame (`0x6223d972 == 1 && 0x6223e308 == 0`). |
| `0x602adce9` (in `0x602adcce`, `StlTake`) | `1` | End of silent-burst frame (`mask 0x408020` / `d1=0x40080000`) when `0x6223d972 == 1 && 0x6223e308 == 1`. |

- **Exposure-time gate in `StlTake` (`0x602acdfc..0x602ace16`):** loads `d0 = *(s16*)(*(0x6223d2d4)->(+60) + 6)`. Cross-checking dark-frame NR decider `0x602b610c` (compares the same field against `-512/-256/0/+256/+512`, `-32768`, `-32767`) confirms this field is **signed APEX Tv × 256** (`0` = 1.0 s, positive = faster than 1 s, negative = slower than 1 s, `-32768` = Bulb, `-32767` = Live Time). `0x602ace02: blt 0x602ace16` **skips `0x60061369(0)` whenever `Tv < 0` (`> 1.0 s`) or `-32768` (Bulb)**. (For `Tv <= 0`, `0x602acd80..0x602acd9f` only sets `0xa2715d1d` via `0x602b65e0 -> 0x60061360`, which pauses `task_BCHK_BATT`, not `0xa2715d1e`.)
- **All 34 capture sequencer states (`0x60439b08..0x60439d9c`) checked:** `StlLiveTake` (`0x602ae738`, Live Time), `LvCompTake` (`0x602a859c`, Live Composite), `HsContTake` (`0x602afdd8`, high-speed burst), `StlUhs` (`0x602ade65`), and all movie tasks **never** call `0x60061369`.

#### 3.2 Pause duration by shooting mode (`analysis/guess`)

| Mode | Sets `0xa2715d1e = 0`? | Duration paused | Exceeds 30 s? |
|---|---|---|---|
| Single shot (`<= 1.0 s`, `Tv >= 0`) | Yes (`RdyFcsRdy1` + `StlTake`) | `RdyFcsRdy1` ~tens–hundreds ms; `StlTake` ~50 ms to ~1.5 s (resumed before dark-frame NR at `0x602ada6c`). | **No.** |
| Held half-press | Only briefly during initial `RdyFcsRdy1` | **Not paused while held:** `RdyFcsRdy1` exits to `RdyFcsRdy2`/`RdyFcsRdy3`/`RdyTrig2Wait` (states 3–6) after `0x602bdda8` restores `1`. | **No.** |
| High-speed burst (`HsContTake` / `StlUhs`) | **No** (except initial `RdyFcsRdy1`) | `0` during burst frames. | **No.** |
| Low-speed / C-AF sequential burst (`StlTake` loop) | Yes, per frame `<= 1.0 s` | Each frame toggles `0 -> 1` (`< 1.5 s`), **but** sustained rapid frames can cause `BCHK_MAIN`'s 1 s poll (`0x60061426`) to repeatedly sample `0xa2715d1e == 0` across the entire burst. | **Unlikely** on E-M10 IV buffer for short bursts, **possible** in a very long JPEG low-speed burst (> 30 s) if tick phase aligns with `0`; monitor elapsed pause time or stop if paused `> 30 s`. |
| Bulb, Live Time, Live Composite, long exposures `> 1.0 s` (`Tv < 0`) | **No** (`StlTake` `0x602ace02` skips `Tv < 0`) | `0` during exposure (only brief initial `RdyFcsRdy1` if half-pressed). | **No.** |
| Movies (all modes) | **No** | `0` (never calls `0x60061369` or BCHK msg 7). | **No.** |

#### 3.3 Can restoring `0xa2715d1e = 1` be missed? (`analysis/guess`)

- **Normal & abort paths in `RdyFcsRdy1`:** `0x602be039` (normal exit to state 3) only receives its completion bits after `0x602bdd8f` calls `0x60061369(1)` and invokes `0x6223eb88->(+4)()`; abort handler `0x602bdf9c` checks bit `0x08` (`0x6029960b(8)`, set by `0x602bdd8f` *after* `0x60061369(1)`) and defers transitioning to `RdyFcsAbort` (state 8) until `0x602bdd8f` runs.
- **Normal paths in `StlTake`:** `rs_readout_decider` (`0x602b6200`) strictly returns `0` or `1` into `0x6223d972`. Capture driver callback `0x602b4718` (registered at `0x602b4331` on mask `0x10000`) writes `g_continue_flg` (`0x6223e308`) once per shot before exposure/readout completion fires `0x602ada1e` (mask `0x12000`) -> `0x602adcce` (mask `0x408020`, `d1=0x40080000`). Thus `0x6223d972 == 0` or `0x6223e308 == 0` resumes at `0x602ada55`, and `0x6223d972 == 1 && 0x6223e308 == 1` resumes at `0x602adce9`; the sole exit `0x602ad9f9` requires bits set by `0x602adb08`/`0x602adcce` after `0x602ada1e`.
- **When `1` CAN be missed / stayed `0`:**
  1. **Intentional BCHK msg `7` (`0x6006119f`):** standby (`0x6143cb37`, resumed only on wakeup msg `6` `0x6143cc85`), full power-off (`0x60061398`), and USB firmup (`0x602d905b`) — never return to `1` during shutdown/firmup.
  2. **Abnormal capture/sequencer fault:** if a hardware/shutter error prevents the `0x14` / `0x12000` / `0x408020` completion masks from firing, `0xa2715d1e` would stay `0` until the next `RdyFcsRdy1`/`StlTake` or reboot.

---

### 4. Charger state machine (`0x600607fd`) and charge states (`analysis/guess`)

Called once per second by `BCHK_MAIN` (`0x60061426 -> 0x60061435`) whenever `0xa2715d1e == 1`. Outer state is `*(u16*)0xa2715cfc` (`1..7`, check table `0x600bb908`, transition matrix `0x600bba14`); substates for outer states `3` and `5` are in `*(u16*)0xa2715cfe` (descriptors at `0x600bd08c`, sub-check tables `0x600bb990`/`0x600bb9b8`, sub-matrices `0x600bccbc`/`0x600bcd4c`). Public charge status `*(u16*)0xa2715d02` is updated via `0x60060114` (posts `0x040a0075`), mapped by `0x602f5dea` and `0x6076ed08`:

| `0xa2715d02` | `0x602f5dea` | `0x6076ed08` | Meaning & transitions in `0x600607fd` |
|---|---|---|---|
| `2` | `0x0000` | `1` (idle) | **Idle / Off** (State `1`): entered at boot (`0x600609c0`), on `0xa2715d00 == 0` stop (`0x6005fd3c` -> `0x600600e3`/`0x600601a8`, zeroes `0x3E`/`0x14`/`0x15` and clears `0xa2715d13 = 0`), or after 30 s with open NTC (`temp >= 180` in State `3` sub `2`, `0x6005fe9f -> 0x600603e4`). |
| `1` | `0x000f` | `0` / `1` | **Pre-check / NTC open (`temp >= 180`)**: battery NTC ADC `*(u8*)0xa2715d06` (`0x60060ec3 -> 0x6005fc1c -> 0xa2715ccc`) `>= 180` (open thermistor / no battery / extreme cold). Waits up to 30 s (`0xa2715d0c` in `0x6005fe9f`), then stops to `2`. |
| `3` | `0x1001` | `50` | **Charging** (State `3` sub `3` -> State `4` -> State `5` subs `4..11`): sets `0x3F`/`0x3B`/`0x14` = `1360/1360/800 mA` for `src == 4` (`448/448/400 mA` otherwise, `0x6005fd7f`/`0x6005fc78`), `0x15` = `8344 mV` when `temp > 70` or `8048 mV` when `temp <= 70` (`0x6005fde9`/`0x6005fcb2`), `0x3E = 6016` (`0x6005ff0e`). Sub `6`: CC/pre-charge (7200 s timer `0xa2715d08` -> `[PWRIC][ERR] T1:`), advances when reg `0x3A` bit 4 clears 3 ticks (`0x6005ff3f`). Sub `7`: CV/taper (14400 s for `src == 4` / 39600 s otherwise in `0xa2715d0a` -> `[PWRIC][ERR] T2:`/`T3:`), advances when `(reg 0x85 & 0xFF) < 4` for 3 ticks (`0x6005ffc0`). |
| `4` | `0x100f` | `100` | **Full** (State `6`, set by `0x600604d9` from State `5` sub `10` `0x60060073` when `0x15 != 8048` and taper current `< 4` for 3 ticks; if `0x15 == 8048`, retries up to 6× with 600 s wait in sub `11` `0x60060097`). |
| `5` | `0x4002` | `127` | **Temperature pause** (State `3` sub `3`, set by `0x60060280`/`0x6006041e`, calls `0x6006016a` -> `0x3E=0, 0x14=0`): entered when `0xa2715d06 <= 48` (hot) or `>= 143` (cold) while charging (`0x6005fe10`), or `<= 50` / `>= 143` in State `3` sub `3` (`0x6005fed0`). **Caution:** stock SM re-checks every 10 s (`0xa2715d10`) and **auto-restarts** once `51 <= temp <= 142` if `0xa2715d00` remains `1`! Part B must call stop and latch until unplug. |
| `6` | `0x4001` | `255` | **Error** (State `7`, set by `0x6006026c`/`0x600604c5`, calls `0x600600bc` -> `0x6006016a`): entered on `CHASBATOK` pin 168 low (`0x6005fd58` -> `0x60021ffe(168) == 0`, `[PWRIC][ERR] CHASBATOK LOW`) or timeout T1 (`7200 s`) / T2 (`14400 s`) / T3 (`39600 s`). |

- **Critical unplug behavior of `0x600607fd`:** Neither State `3`, `4`, `5`, `6`, nor `7` polls `0x60116927(0x400)`! `0x6005fd3c` only checks `0xa2715d00 == 0`. On unplug while `0xa2715d00 == 1`, the SM only leaves State `5` if `CHASBATOK` (`0x60021ffe(168)`) drops (turning unplug into Error `6`!), and in State `6` (Full) even `0x60021ffe(169) != 1` leaves it stuck in State `6` (`0x600bbbf4`). Therefore Part B **must** detect unplug via `0x60116927(0x400) != 0` and call stock stop (`0x602f5d85`).

---

### 5. Part B active-screen & stop-condition signals (`analysis/guess` unless noted)

#### 5.1 Active screen check (Part B.1: "normal shooting or on the USB screen")

- **Why `0x61bfe2cc` (`CA_STATE` in `usb_charging_log.md`) read `0000` on the real camera (`camera-tested` in `usbchg_autotest1.txt`; `analysis/guess` root cause):**
  - `0x60cc47e9..0x60cc48fb` dynamically heap-allocates each 252-byte SubAppState object via `0x60a47c4b(252)` and frees it on every SubApp switch (`0x60cc4778`). `0x61bfe220` (`+172 = 0x61bfe2cc`) is only where `SubAppStateShooting` happened to land in `om-emu`; on real hardware the heap address differs, so reading `0x61bfe2cc` directly is **unreliable**!
- **Authoritative static-pointer chain (`analysis/guess`, not yet `camera-tested`):**
  - **Main SubApp Manager `mgr = *(void**)0x6233a3a0`** (`0x60cf5bf6 -> 0x60cc478b`):
    - `*(u32*)(mgr + 80)` = active SubApp index: `0` = `BOOT` (`0x60ceed89`), **`2` = `SHOOTING`** (`0x60cf1519`), `3` = `PLAY` (`0x60cf0f69`), `4` = `PLAY HDMI` (`0x60cf133d`), `5` = `MISC` (`0x60ceefd4`: power-off, sleep, charge `0x200d`, firmup, battery-empty, temp-error, damage), `6` = `WIFI` (`0x60cf2db1`), `7` = none/transitioning.
    - `obj = *(void**)(mgr + 76)` -> when non-NULL, `*(u32*)(obj + 172)` is the active CA state (e.g. `0x5100` still live view, `0x5300` movie standby, `0x5306` movie recording, `0x57xx` menu/SCP, `0x200d` off-charging).
  - **PC/USB SubApp Manager `pcmgr = *(void**)0x6233a3a8`** (`0x60cf5c41 -> 0x60cc4f7a`):
    - `pcobj = *(void**)(pcmgr + 88)` (`SubAppStatePc` `0x60cf0cc8`, created at `0x60cc4e0b`/`0x60cc4f51`): when non-NULL, `*(u32*)(pcobj + 172)` is `0x6000` (USB select menu, `0x60cd62d9`) vs `0x6003` (active PC/MTP/Storage session, `0x60cd64a0`).

#### 5.2 Complete Part B.3 stop-condition signal table

| Stop condition | Signal(s) & E140 addresses | Reliability & caveats |
|---|---|---|
| **Unplug** | `0x60116927(0x400) != 0` (`camera-tested`), plus `0x4D` bit 14 == 0 (`camera-tested`). | **Reliable.** Clear full/temp/error latch only after `0x60116927(0x400) != 0` is observed. |
| **Charge state full / temperature / error** | `*(u16*)0xa2715d02` (`4` = full, `5` = temp, `6` = error, `1` = open NTC; `0x60060114` / `0x602f5dea`). | **Reliable.** Must call stop and latch until unplug because `5` (temp) otherwise auto-retries after 10 s (`0x6005fed0`). |
| **Camera heat warning** | `*(u16*)0xa2716006 >= 2` (`0x60066d2e -> 0x60306ea5 -> SystemControl::getTemperatureState` `0x607b04a0 -> 0x60771a4a`: `0/1` = normal, `2/3` = heat warning `EV_TEMPERATURE_UP`, `4` = thermal shutdown `EV_TEMPERATURE_HIGH` / `warningTemperatureHigh` `0x60cd61e6`). | **Reliable** for main body/sensor heat warning & shutdown (lock-free Sec 0 halfword). **Minor gap:** separate CCD-overheat event `0x04125000` (`0x60070125`, gated by `*(u8*)0x6203c8e4 == 0` -> `OLY_CCD_TEMPERATURE_OVER`) is event-driven and not reflected in `0xa2716006` (would need an event hook or also checking `0x6076f375`). |
| **Movie recording** | `*(u32*)0x61fa74fc` in `{15, 16, 17, 18}` (read by `Shooting::getMovieState` `0x607f80a1 -> 0x6078d1db -> 0x6076a6fe`; written by `0x6076b2e6`), plus CA state `0x5306` via `0x6233a3a0`. | **Reliable** (lock-free u32 in BSS, written by `CmpMov` state machine). |
| **Sleep / LCD-save** | (1) Auto-sleep & auto-power-off (`OlyHfwSleepTimer` `0x6081c746`) are **already suppressed by stock when USB is connected** (`0x6081c89b: 0x6076ee8c() != 0` cancels timer).<br>(2) Full sleep (`executeSleepSubAppStateMisc` `0x60cef97a` -> `startSleep` `0x607aff03 -> 0x607aa137`): CA switches `*(u32*)(*(void**)0x6233a3a0 + 80)` to `5` (`MISC`) before standby `0x6143cb37` sends BCHK msg `7`.<br>(3) Backlight dim / LCD-save (`0x6081c75d -> 0x60307d1a(1)`, **not** suppressed by USB): `*(u32*)0x622567e4 != 0` (`1` = dim, `2` = off). | **Reliable if checked outside `0xa2715d1e == 1`**, **UNRELIABLE if polled only inside `BCHK_MAIN`'s `0xa2715d1e == 1` tick** (once `0x6143cb37` sends BCHK msg `7`, `0xa2715d1e` becomes `0` and the tick stops running!). |
| **Power-off** | Power switch off `0x60cc73f8() == 1` (`getLeverSwitchState` + sid `15260`), CA `SubAppManager + 80 == 5` (`MISC`), entry of `executePowerOffSubAppStateMisc` (`0x60cef2eb`). | **Reliable** if hooked at `0x60cef2eb` / `0x60cd5ffb` (and checked via `0x60cc73f8()`). Polling only in 1 s `BCHK_MAIN` tick risks racing `0x60cd5ffb` / `0x60060f2f` (which sends BCHK msg `7`). |
| **Firmware update** | USB firmup: `0x6099fea8` (`start_usb_firmup`) -> `0x602d8f8b` (`api_firmup.c` -> BCHK msg `4` + msg `7` at `0x602d905f`), inside USB data (`0x6233921c != 0`) / `SubAppStateMisc` (`CAM_MISC_FIRMUP`, `idx 5`). | **No dedicated early Sec 0 RAM flag found** across all firmup types (USB vs lens/accessory `0x60f1a400`); once `0x602d905b` sends BCHK msg `7`, `0xa2715d1e = 0` disables `BCHK_MAIN` tick. Covered reliably only by combining: (a) active-screen guard (`idx == 2` Shooting or USB menu `0x6000` only -> `CAM_MISC_FIRMUP` is `idx 5`), (b) USB-data guard (`0x6233921c != 0`), and (c) hooking `0x602d8f8b` before `0x602d905f`. (`OK+Power` bootloader recovery never boots main FW.) |
| **Start of any USB data session** | `*(u16*)0x6233921c != 0` (USB device IP state, `0x60023607` / `0x60c57dc8`, covers Storage, MTP, Print, PC tether, PCM, USB firmup), plus `MEDIA_STATUS` `0x61fa9020` / DevLink `0x61fa90a8 -> 0x622ca890` (`camera-tested` `db=0xe6` on Spara/MTP) and `SubAppStatePc` leaving `0x6000` -> `0x6003` (`startPc` `0x60cd6441`). | **Reliable** (multi-signal; `0x6233921c` covers all USB protocols, `startPc` fires before USB enumeration begins). |

---

### 6. Part B.5: Power-off handover order (`analysis/guess`)

Tracing `executePowerOffSubAppStateMisc` (`0x60cef2eb`), `0x60cd5ffb`, `0x607b20fd -> 0x60772b5b -> 0x607a94e2`, `0x607afe14 -> 0x607722ff -> 0x607a9b96`, and `SubAppStateCharge` (`0x60cf0763`):

1. **Power switch turned OFF** -> CA switches to `SubAppStateMisc` (`mgr + 80 = 5`) and invokes `executePowerOffSubAppStateMisc` (`0x60cef2eb`).
2. **Our Part B stop (MUST run here, BEFORE `0x60cd5ffb`):**
   - Executed on a CA/non-`BCHK_MAIN` task (e.g. hook at entry of `0x60cef2eb` or `0x60cd5ffb`), while SD is still mounted (so the logger can record the stop reason) and `BCHK_MAIN` is still running (`0xa2715d1e == 1`).
   - Calls `0x602f5d85()` (`0x60060a0c(0)`): sets `0xa2715d00 = 0`, `0xa2715d13 = 1`, waits up to 1.5 s for `BCHK_MAIN` to write `0x3E/0x14/0x15 = 0`, return to State `1` (`0xa2715d02 = 2`), and clear `0xa2715d13 = 0`.
3. **Stock shutdown before charge (`0x60cef583 -> 0x60cd5ffb`):**
   - Checks `0x60cc73f8() == 1` (power switch off), `0x60cc9e20(0) == 1` (USB cable in), `0x61fb072c != 2`.
   - `0x60cd5ffb` calls `PowerSupplyControl` vtable `+56` (`0x607b411d -> 0x6076ed84 -> 0x602f5ea0`, returns `3` for `src == 4`), then calls **`SystemControl::shutDownBeforeChargeStart(1, 1)`** (`0x607b20fd -> 0x60772b5b -> 0x607a94e2` `startShutDown`), which saves settings (`0x602db44f`) and shuts down imaging/display/peripherals, then calls `MediaControl::changeMediaAutoMount(0)` (unmounts SD — **no logger SD writes may occur after this point!**).
   - **Key distinction:** unlike full power-off `SystemControl::shutDown` (`0x607afe14 -> 0x607a9b96 -> 0x60306042 -> 0x60060f2f -> 0x60061398`), `shutDownBeforeChargeStart` (`0x607a94e2`) does **NOT** call `0x60060f2f` / `0x60061398` (does NOT send BCHK msg `7`), so `BCHK_MAIN` stays alive for off-charging.
   - `0x60cef590` sets next CA state `(192, a0) = 8205` (`0x200d`, `SubAppStateCharge`).
4. **Stock charge start (`0x60cf0763` in `SubAppStateCharge`):**
   - Waits up to 5 s for BLE idle (`0x60cf8add +112`), checks `0x60cf0bfb()` (power switch still off, cable still in), and calls **`PowerSupplyControl::startCharging()`** (`0x607b3f46 -> 0x6076f184 -> 0x602f5d1f -> 0x60060a0c(1)` + `0x6081cbb0(1)`).
   - (If user turns camera back ON from off-charging, key-edge ISR `0x6006148e` -> `0x6006089e` sends BCHK msg `10` -> `0x60060896 -> 0x600600f0` immediately zeroes `0x3E/0x14/0x15`, matching `camera-tested` log behavior.)

---

### 7. Part B.6: Battery level reading (`0xa2715cc2`) & low-battery shutdown (`analysis/guess`)

- **How battery level and empty-battery shutdown work (`0x60061217`, `0x6005f5b4`, `0x6005fb48`):**
  - `task_BCHK_BATT` (`0x60061217`) runs on its own task loop every `10 s` (`2 s` when `0xa2715d1c == 5`), **independent of `0xa2715d00`** (`xref 0xa2715d00` has 0 hits in `BCHK_BATT` / `0x6005f5b4`).
  - `0x6005f5b4` reads **10-bit ADC channel 1** (`0x6005f444(1) >> 2`), maps terminal voltage + temperature band (`0x6005fbf5`) + camera load mode (`0x6005f890 -> 0x6005faa8`) to `new_level` in `{100, 60, 30, 5, 1}`, and calls **`0x6005fb48(new_level)`**.
  - **Strictly monotonic decrease (`0x6005fb48..0x6005fb73`):** updates `*(u16*)0xa2715cc2 = new_level` and posts `0x040a0081` **only if `cur > new_level` OR `cur == 0`**. When `new_level == 1`, `0x6005fb90` prints `"Battery Level Empty"` (`0x600bb8f2`) and posts **`0x040a0071`** -> `OlyHfwDevPower` (`0x6076ef32`) -> HFW -> CA `0x01080014` (`0x60cd61a0`, `warningEmptyBattery` -> `SubAppChgReq = 6`) -> `executePowerOffSubAppStateMisc` (`0x0b000005` -> `shutDown(1, 5, 0)`). Nothing in `0x6005fb48`, `0x6076ef32`, or `0x60cd61a0` suppresses `0x040a0071` while USB is connected.
- **Effect of starting and stopping charge while on — TWO CRITICAL HAZARDS:**
  1. **While charging (`0xa2715d00 = 1`, electrical voltage inflation):** Because the gauge is purely voltage-based (no coulomb counter), charging current (`800 mA`) raises terminal voltage (`V_bat = V_ocv + I_chg * R_int`). While charging: (a) the displayed gauge (`0xa2715cc2`) cannot climb upward because `0x6005fb48` is monotonically non-increasing; (b) if USB covers or exceeds camera load, elevated terminal voltage can **mask** a weak/low battery until charging stops or load spikes; (c) if camera load exceeds USB input so `V_bat` still sags below the empty threshold, `0x040a0071` **still fires** and shuts down cleanly.
  2. **On calling stock stop (`0x602f5d85()` -> `0x60060a0c(0)` -> `0x6005f745(0)`):** Stock stop **zeroes `*(u16*)0xa2715cc2 = 0`** (and prop `4978 = 0`, `0xa2715cc0 = 0`) so the next `BCHK_BATT` measurement re-initializes `0xa2715cc2` from the post-charge voltage (allowing the gauge to update upward, or immediately fire `0x040a0071` if empty). **HOWEVER**, for the **up to 2–10 s window** while `0xa2715cc2 == 0` before `task_BCHK_BATT` wakes up from `0x60051a35(10000)`:
     - `0x6076ec84()` (`PowerSupplyControl::getBatteryLevel` `0x607b3d3d` and sleep timer `0x6081c8e1`) executes `0x6076eca1: cmp 1, d0; bls` -> **maps `0 -> 1` (EMPTY, returned as level `5` by `0x607b3daf`)!**
     - `0x6005f745(0)` does **not** post `0x040a0071` itself (so it does not trigger immediate forced shutdown via `0x040a0071`), and `0x6081f17c` checks `cmp 1, d0` (not `<= 1`), **but** any CA/UI code polling `PowerSupplyControl::getBatteryLevel` during that window will transiently see "battery empty" unless `0x60061324({2, 0})` (`0x6005f5b4`) is triggered right after stopping (once `0x14 == 0`) to repopulate `0xa2715cc2` immediately.
     - Note: in `usbchg_autotest1.txt` (`camera-tested`), battery read `100` throughout, so actual voltage behavior under load and transient `0xa2715cc2 = 0` UI effect are **not yet camera-tested**.

---

### 8. Summary answers to Phase 2 tracing questions

1. **Part A wall adapter (`src = 4`) vs computer before USB menu (`analysis/guess`, medium confidence):** Timing is solvable by calling `0x60060aa5()`/`0x602f5ea0()` fresh before the USB menu (`0x6233921c == 0` until `startPc` `0x60cd6441`; unplug clears PHY cache `0x623392a8` via `0x60c59bd3`, while `0xa2715d04` stays stale `4` because nothing clears it on unplug). **However, electrical discrimination on CDP computer ports is unproven:** `0x60023710` does only DCD + one 1-bit check (`0x98f20044=0x301` -> `0x98f20038` bit 16) and never emits a separate CDP code (`2`). A charge-only cable into a Mac gave `src = 4` (`camera-tested`, shorted D+/D− = DCP, cannot carry data), and no real data cable has been `camera-tested` yet; if a computer BC1.2 CDP port returns `src = 4`, skipping the USB menu would block data access on that port.
2. **`0xa2715d1e = 0` pause duration & resume (`analysis/guess`, high confidence on durations / medium-high on miss edge cases):** Only `RdyFcsRdy1` (`0x602bdb14` -> `0x602bdda8`), `StlTake` for `Tv >= 0` (`<= 1.0 s`, `0x602ace0f` -> `0x602ada55`/`0x602adce9`), and BCHK msg `7` (`0x6006119f`: standby/power-off/firmup) clear it. Single shots `<= 1 s`: `< 1.5 s` (resumed before dark-frame NR); held half-press: not paused during hold; Bulb/Live Time/Live Composite/exposures `> 1 s`, `HsContTake`/`StlUhs` bursts, and movies: **never** paused. Sequential `StlTake` bursts toggle `0 -> 1` per frame (risk of repeated 1 s tick collisions if a burst lasts `> 30 s`). Normal/abort paths always restore `1`; can only be missed on BCHK msg `7` or a sequencer hang/fault.
3. **Part B stop conditions lacking a reliable/standalone signal (`analysis/guess`, high confidence):** (a) **Firmware update** has no standalone early Sec 0 flag across all update types before `0x602d905f` sends BCHK msg `7` (must combine active-screen check + USB-data `0x6233921c != 0` + hook on `0x602d8f8b`); (b) **CCD-overheat** `0x04125000` (`0x60070125`) is event-only (not in `0xa2716006`, though main heat warning & thermal shutdown are reliable via `*(u16*)0xa2716006 >= 2`); (c) **Sleep / power-off / firmup** are **missed** if checked only inside `BCHK_MAIN`'s `0xa2715d1e == 1` tick because BCHK msg `7` disables that tick; (d) **Active screen via `0x61bfe2cc` is broken on real hardware** (`camera-tested` `0000`, heap-allocated) — must dereference `*(void**)0x6233a3a0` (`+80` SubApp idx, `+76 -> +172` state) and `*(void**)0x6233a3a8` (`+88 -> +172` `SubAppStatePc`), which still need camera verification.
4. **Stock start routine side effects (`analysis/guess`, high confidence):** L1 `0x60060a0c(1)` / L2 `0x602f5d1f()` do **only** `0xa2715d00 = 1` and `0xa2715d13 = 0` (+ trace log) — safe on a running camera. **Avoid L3/L4** (`0x6076f184`/`0x607b3f46`), which call `0x6081cbb0(1)` disabling sleep & power-off timers without restoring them on stop, and **avoid L5** (`0x60cd5ffb`/`0x60cf0763`), which shuts down peripherals and unmounts SD. **Stop caution:** L1/L2 stop (`0x60060a0c(0)`/`0x602f5d85()`) blocks up to 1.5 s waiting on `BCHK_MAIN` (cannot be called from `BCHK_MAIN`) and zeroes `0xa2715cc2 = 0` via `0x6005f745(0)` (causing `0x6076ec84` `getBatteryLevel` to report `1`/empty for up to 10 s until the next `BCHK_BATT` sample).

