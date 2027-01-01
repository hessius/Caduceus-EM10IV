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
3. Stop on: unplug, charge state "full" (`0xa2715d02 == 4`, **never** the five-step battery level `0xa2715cc2`), "temperature" (`0xa2715d02 == 5`) or "error" (`0xa2715d02 == 6`), camera heat warning, movie recording, sleep, power-off, firmware update, and the start of any
   USB data session. Don't restart after full, error or temperature until the cable has been unplugged.
4. The state machine is paused around focusing and shooting (`0xa2715d1e` = 0). Show how long it can stay paused; if longer than 30 s, stop charging first.
5. Switching off with the cable in must hand over to stock charging as before. Show the order of stop, shutdown and stock start.
6. Work out what starting a charge does to the battery level reading and low-battery shutdown. A low battery must still shut down safely.
7. Keep the logger in the build, and add the reason for each start and stop to its rows.

**Tests:** options off byte-identical; each stop condition exercised in om-emu by poking its input; the usual audits; one full regression.
**Stop and report** if a stop condition can't be implemented, a stock limit would have to change, or A can't tell a wall adapter from a computer in time.
Deliver code, tests, a write-up in this file and a camera test sheet. Claude reviews before an image is handed over.
**First camera test:** attended, about 10 minutes, battery at 50-80 %, stock battery and adapter, hand check for heat, unplug at anything unexpected.

**Reviewer additions (2026-12-26):**
1. **Battery voltage in the log:** `0xa2715cc2` is a five-step value that only falls, so it cannot show charging. Add a raw 10-bit pack voltage column (`vbat`) to `feature_usb_charge_log` via `0x6005f444(d0=1)` (mean of 4 samples, frame `[d2,d3,a2,a3],60`) from the existing `BCHK_MAIN` tick, at most once per log row, after verifying multi-caller and hang safety on E140 (or tapping `0x6005f680` if unsafe — see Section 9 below; **`0x6005f680` was NOT hooked**).
2. **Full-battery stop rule correction:** always use the charger state `0xa2715d02` (`== 4`), never `0xa2715cc2` (updated in Part B item 3 above).
3. **Part A opt-in & fresh check:** require `EM10MOD/USBLIVE.ON` on the card (read once at start-up through the safe file context) and a fresh source-type check (not cached `0xa2715d04`) returning `4`. Part B remains under review — no Part B code yet.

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

---

## Implementation: Part A (`--usb-live`) and battery voltage column (`vbat`)

Scope: **Part A (`feature_usb_live`) and the `vbat` column in `feature_usb_charge_log` ONLY.** No Part B code was written: nothing starts or stops charging, writes a charger register, or modifies `0xa2715d00`. All runtime results below are **`emulator-only`** and all firmware disassembly arguments are **`analysis/guess`**; nothing in this section is `camera-tested`.

### 9. Battery voltage column (`vbat`) in `feature_usb_charge_log`

#### 9.1 E140 verification of `0x6005f444(d0=1)` (`analysis/guess`)

Disassembly of `0x6005f444`, its callback `0x6005f55e`, and `PER_ADCONV` (`0x6006595c -> 0x600659b8`, `0x6006589a`, `0x60065be0`, `0x60065c20`) on E140 v1.1 confirms:

- **Signature & frame:** `0x6005f444(d0 = channel)`, call frame `[d2,d3,a2,a3],60`. With `d0 = 1` (battery pack ADC channel), it queues 4 conversions into a caller-stack array `(32,sp)`, computes the 10-bit mean in `d0`, and frees its request struct (`0x60022700` alloc 56 B / `0x60022732` free).
- **Concurrent callers cannot collide:**
  1. Each caller allocates its own 56 B request block and keeps its sample buffer on its own stack.
  2. Each caller reserves a unique 1-bit mask by rotating `*(u32*)0xa2715cbc` under `bus_lock(0)` (`0x6006a932`) / `bus_unlock(0)` (`0x6006a97b`), then waits (`wai_flg` `0x60051ab5`, timeout `-1`) and clears only its own bit on event flag `*(u16*)0x60040ca6` (set by callback `0x6005f55e`).
  3. `PER_ADCONV` (`0x600659b8`) serializes hardware access under `bus_lock(0)` + `ssc_lock(0x0d0c000d)` with an 8-slot FIFO (`0xa2715f80..0xa2715f9f`, count `*(u8*)0xa2715fa2`).
  4. **Stock `BCHK_MAIN` already calls `0x6005f444` every 1 s:** `0x60061426 -> 0x60061324({1,0}) -> 0x6005fc40` invokes `0x6005f444(4)` and `0x6005f444(6)` on the exact same `BCHK_MAIN` task concurrently with `task_BCHK_BATT` (`0x6005f5b4 -> 0x6005f444(1)`).
- **Two real hang hazards found and guarded in `usbchg.s`:**
  1. `0x6005f444` does **not** check whether `0x600659b8` returned `3` (FIFO full, `count >= 8`) before calling `wai_flg(-1)`.
  2. Calling `0x6005f444` while `PER_ADCONV` is suspended (`*(u8*)0xa2715fa3 != 0`, set by `0x6006589a` during shutdown/standby) queues the request without starting the ADC, hanging `wai_flg(-1)` forever.
  - **Guard in `usbchg.s`:** `0x6005f444(1)` is called at most once per log row (`>= 10 s`), **only** when `*(u8*)0xa2715d1e == 1` **and** `*(u8*)0xa2715fa3 == 0` **and** `*(u8*)0xa2715fa2 < 6` (leaving >= 2 FIFO slots free). Otherwise `vbat` records `ffff` without touching the ADC.
- **`0x6005f680` status:** **`0x6005f680` was NOT hooked.** It remains completely stock for future battery-percentage work.

#### 9.2 Log format, hook sites, space, and load order

- **Format:** header bumped to `# usbchg v2 ms ticks ca usb bat vbat tmp perm en chg src st sub dp db if r14 r15 r39 r3a r3b r3c r3d r3e r3f r4d r4e` (27 columns). `R_VBAT` (`u16`) uses existing 2-byte alignment slack at offset `50` inside each 56 B ring record (`RING_CAP = 60`, total heap block unchanged at `4096 B`).
- **Sites & sizes (v2 `v0.5.2` defaults):**
  - Sec 1 ext (`reloc1`): **1,340 B** (`0x60213f60` solo, `0x602141a0` with `--usb-live`; zero image stores).
  - Sec 0 (resident from reset, 55 B total): `0x60061194` (5 B, bypass wrapper `0x6006143d`), `0x600613fa` (19 B, in-place READY-bit-8 gate checking `0xa272e471`), `0x60061426` (31 B, stock tick body tail-branching to `0x600613fa`).
  - Fixed RAM (`.bss`, zeroed at boot): **4 B** at `0xa2682ce8..0xa2682ceb` (`USBCHG_STP`).
- **Load-order argument (Hard Rule 5, `analysis/guess`):** Sec 0 (`0x60061426`) runs before Sec 1 is copied. Every jump from Sec 0 to Sec 1 ext passes through the in-place READY-bit-8 gate at `0x600613fa` (`btst 1,(0xa272e471); beq 1f; jmp usbchg_tick; 1: ret [],8`), which sits in Sec 0 itself (`gate_sec = 0 <= site_sec = 0`). Before Sec 1 ext is copied, the gate returns directly with zero Sec 1 references.

---

### 10. Part A (`--usb-live`, `port/patches/feature_usb_live/`)

#### 10.1 Design, opt-in file, and E140 `fopen` 2-letter extension quirk

- **Build flag:** `--usb-live`, **off by default** (`port/config/modules.json`, `port/config/e140.json` `usb_live_sites` with `only_with: "feature_usb_live"`, `port/scripts/build_em10iv.py`). Requires layout `v2`, `feature_sec1_ext`, and `feature_sd_loader`.
- **Opt-in file (`EM10MOD/USBLIVE.ON`):**
  - Probed read-only **once** per boot (`UL_OPTIN`: `0` = unprobed, `1` = present, `2` = absent) via `ul_probe_stub` chained into `feature_sd_loader`'s `do_debug` (`sd_gate` `HLS_TID` safe file context, `COPIED == 0x1ff`, `MEDIA_STATUS == 0xf000`, `0x6233921c == 0`).
  - If power-on with a cable already plugged in reaches `startServiceBootSubAppStateBoot` (`0x60cd55a4`, after `MediaMountEnd` sets `MEDIA_STATUS == 0xf000`) before `sd_gate` fires, `ul_boot_eval` runs the same one-shot `ul_probe()` once. Without `EM10MOD/USBLIVE.ON`, `UL_OPTIN` latches to `2` and all hooks execute 100% stock paths.
  - **Important E140 `fileif.c` quirk discovered in `om-emu` (`emulator-only`):** E140's stock `fopen` path parser always slices the last 3 bytes as the extension, so `"C:\\EM10MOD\\USBLIVE.ON"` is parsed as `USBLIV.EON` and returns `NULL` on **both FAT32 and exFAT**. Passing a single trailing space (`"C:\\EM10MOD\\USBLIVE.ON "`) gives extension `"ON "` and opens the normal user-created file `EM10MOD/USBLIVE.ON` on **both FAT32 and 64 GiB exFAT**. *(Note for future Part B: `EM10MOD/USBCHG.ON` will need the same `"C:\\EM10MOD\\USBCHG.ON "` trailing space.)*

#### 10.2 Hook sites, section/space budget, and load-order argument

| Hook site | Sec | Width | Target in Sec 1 ext | Task | Purpose (`analysis/guess`) |
|---|---|---|---|---|---|
| `sd_loader` `do_debug` tail | 3 | 0 B extra stock | `ul_probe_stub` (`0x60211000`) | `HLS_TID` | One-shot `EM10MOD/USBLIVE.ON` probe in safe file context (`COPIED == 0x1ff`, `MEDIA_STATUS == 0xf000`). |
| `0x6076f100` (`OlyHfwDevPower`) | 5 | 11 B | `ul_hfw_conn` (`0x6021110a`) | `HLS_TID` | Plug-in while on & boot `0x02000400`: runs `ul_check_wall()`; suppresses HFW event `7` (`OLY_USB_CONNECTED`) and sets `UL_SUPP = 1` **only** if `UL_OPTIN == 1 && fresh src == 4`. Otherwise clears `UL_SUPP` and executes stock event `7`. |
| `0x6076f11a` (`OlyHfwDevPower`) | 5 | 9 B | `ul_hfw_disc` (`0x60211179`) | `HLS_TID` | Unplug: clears PHY cache `0x623392a8 = 0` when `0x60116927(0x400) != 0` and clears `UL_SUPP = 0`. Suppresses HFW event `8` (`OLY_USB_DISCONNECTED`) **only** when `UL_SUPP` was `1` **and** `*(void**)0x6233a3a0 != NULL` **and** `*(u32*)(mgr + 80)` is NOT `0` (`Boot`) or `5` (`Misc`/PowerOff/`SubAppStateCharge`). Prevents Shooting's `0x60cd89ae` from triggering `CAM_MISC_POWER_OFF` on unplug while keeping off-charging unplug exit 100% stock. |
| `0x60cd55a4` (`startServiceBootSubAppStateBoot`) | 6 | 5 B | `ul_boot_hook` (`0x60211195`) | `CA_MAIN` | Power-on with cable already in: intercepts `boot_service_work == 4` (after `0x60cd5b2b` and `MEDIA_STATUS == 0xf000`); runs one-shot `ul_probe()` if needed + `ul_check_wall()`; if wall adapter (`src == 4`), sets `UL_SUPP = 1` and rewrites `0x6233a26c = 1` (normal Shooting boot) instead of USB menu. Avoids the `0x60cd5c5b` trap (which forces power-off `17` if `isUsbConnected(0)` returns `0` during `boot_service_work == 4`). |
| `0x60cc9e20` (`isUsbConnected`) | 6 | 6 B | `ul_is_usb` (`0x602111d8`) | `CA_MAIN` | **`d0 == 0` stays 100% stock** (power-off `0x60cef4c6`/`0x60cef56e` -> `SubAppStateCharge`, Boot, `SubAppStatePc`). Only for **`d0 == 1`** (Play/Shoot/PlayHdmi UI mode transitions that otherwise kick to req `35` USB menu), returns `0` while `UL_SUPP == 1 && UL_OPTIN == 1 && *(u16*)0x6233921c == 0`. |

- **Space used (v2 `v0.5.2` defaults):**
  - Sec 1 ext (`reloc1`): **620 B** (allocated dynamically via `reloc1`; zero image stores; zero `clr aN`).
  - Stock sites: **31 B** total (20 B in Sec 5, 11 B in Sec 6).
  - Fixed RAM (`.bss`, zeroed at boot by `hw_fill_zero`, 0 stock ROM xrefs): **2 B** at `0xa2682ce6..0xa2682ce7` (`UL_FLAGS` bitfield `[1:0]=OPTIN, [2]=SUPP, [6:4]=LAST_SRC` updated under `bus_lock(0)`, plus `UL_BUSY`), moved out of `0xa2682cec..0xa2682cef` (reserved for another branch) into the unused 2 B gap between `feature_trace` (`0xa2682ce0..0xa2682ce5`) and `USBCHG_STP` (`0xa2682ce8..0xa2682ceb`).
- **Load-order argument (Hard Rule 5, `analysis/guess`):** E140 copies sections strictly in order `1, 2, 3, 4, 5, 6, 7, 8, 9`. Every Part A hook site sits in Section 3 (`sd_loader`), Section 5 (`0x6076f100`, `0x6076f11a`), or Section 6 (`0x60cd55a4`, `0x60cc9e20`), and every target sits in the Section 1 extension (`target_sec = 1 <= site_sec ∈ {3, 5, 6}`). Zero forward section crossings occur, so no section gate is needed.
- **Unchanged stock behaviors:**
  - `0x60116927(0x400)` is **never** modified or faked.
  - Power-off with adapter in (`0x60cef2eb` calls `0x60cc9e20(0)` -> stock `1`) hands over to `SubAppStateCharge` (`mgr + 80 == 5`), and subsequent unplug emits HFW event `8` cleanly.
  - Movie recording's direct `0x02020400` listener (`0x609570e7`) is untouched (plugging in a cable during active movie recording still stops recording as stock).

#### 10.3 Fresh source-type check: timing, task, 2nd-call and active-USB-session safety (`analysis/guess`)

- **Tasks where it runs:**
  - Plug-in while on (and boot `0x02000400`): **`HLS_TID`** (`OlyHfwDevPower` at `0x6076f100`). Note that stock `OlyHfwSystemEventForwarding` (`0x6081f10f`) already runs `0x602f5ea0 -> 0x60060aa5` on `HLS_TID` for `0x02020400` immediately before `OlyHfwDevPower`.
  - Power-on with cable already in: **`CA_MAIN`** (`startServiceBootSubAppStateBoot` at `0x60cd55a4`).
- **Time cost:** `0x60060aa5 -> 0x60023639 -> 0x60023710`:
  - Cold PHY probe (`*(u8*)0x623392a8 == 0`): `0x60023639` runs 2× `dly_tsk(1)` (2 ms) + `0x60023710` runs `1..14`× `dly_tsk(50)` (50..700 ms DCD poll) + `dly_tsk(30)` (30 ms) + optional `dly_tsk(5)` (5 ms) = **`87..737 ms`** (~0.09–0.74 s, up to ~0.8 s with clock-gate/PHY power-up overhead).
  - Subsequent call during the same cable insertion (`*(u8*)0x623392a8 == 1`): **`< 1 ms`** (`0x60023639` returns cached `*(u32*)0x623392ac` without touching the PHY).
- **Why a second call is safe:**
  1. During the same insertion, `0x60023639` sees `0x623392a8 == 1` and returns the cached result without re-probing the PHY.
  2. Between insertions, stock key-edge callback `0x60c59bd3` clears `0x623392a8[0..2] = 0` on key `0x400` rising edge, and `ul_on_unplug` also clears `0x623392a8 = 0` when `0x60116927(0x400) != 0`, guaranteeing the next plug-in always runs a fresh probe (never fooled by stale `0xa2715d04 == 4`).
  3. Cross-task overlap (`HLS_TID` vs `CA_MAIN` at boot) is serialized by `UL_BUSY` (`0xa2682ce7`), acquired/checked under `bus_lock(0)`/`bus_unlock(0)` (released before `dly_tsk(20)`, bounded `50 × 20 ms = 1 s` timeout failing safe to stock).
- **Why a call during an active USB session is safe:**
  - `ul_check_wall` calls `0x60023607()` (`*(u16*)0x6233921c`) both before acquiring `UL_BUSY` and immediately before calling `0x60060aa5`; if non-zero, it immediately returns `0` (stock) without calling `0x60060aa5`.
  - Belt-and-suspenders: `0x60023639` itself also checks `0x60023607()` before powering/touching the PHY and returns `1` (`src = 3 != 4`).

---

### 11. Verification results (verbatim, `emulator-only` / host audits)

All checks below were run on commit `0ca2af7` (`agy/usb-charge-on`). Full regression (`test_em10iv_emu.mjs`) was intentionally skipped in this step per instructions; no flashable image was built.

#### 11.1 Options OFF byte-identical & Part B boundary check

```text
OFF byte-identical vs port/releases/v0.5.2-test16/edits.json: PASS (848 edits, 0x100 sha256=62f3bca31af9eff26d555fbc4b0d7fc195173eae35869211f1fc39f4da5ca4f2)
FIXED_RAM_RANGES declared across port/patches:
  feature_crash_log ['0xa2ae8100..0xa2aea5b3 (9396 B)']
  feature_lens_corr ['0xa2682cd8..0xa2682cd8 (1 B)']
  feature_screenshot ['0xa2682cdc..0xa2682cdf (4 B)']
  feature_trace ['0xa2682ce0..0xa2682ce5 (6 B)']
  feature_usb_charge_log ['0xa2682ce8..0xa2682ceb (4 B)']
  feature_usb_live ['0xa2682ce6..0xa2682ce7 (2 B)']
```

#### 11.2 Part A `om-emu` verifier (`node port/scripts/emu_harness/verify_usb_live_emu.mjs`, `emulator-only`)

```text
[PASS] 1. RAM write-probe: 0xa2682ce6..0xa2682ce7 (and cached 0x62682ce6..e7) starts 0 and untouched across LV/menu/S1/S2/play (emulator-only)
[PASS] 2. Without EM10MOD/USBLIVE.ON: source stub 0, 1, 3 all stay 100% stock on plug, unplug, isUsbConnected, and boot-with-cable (emulator-only)
[PASS] 3. With EM10MOD/USBLIVE.ON: raw=0/1 stock, raw=3 skips USB menu (0x60116927 untouched, isUsbConnected(0)==1 for power-off, (1)==0 for UI), 2nd call cached, USB IP active safe, unplug suppresses event 8 in Shoot & emits in Misc/Charge, stale 0xa2715d04==4 beaten by fresh check, power-on with cable works for raw=0/1/3 (emulator-only)
[PASS] 4. exFAT (64 GiB SDXC): sd_gate finds EM10MOD/USBLIVE.ON -> UL_OPTIN=1 (emulator-only)
ALL feature_usb_live om-emu checks PASSED (emulator-only).
```

#### 11.3 Charger logger + `vbat` `om-emu` verifier (`node port/scripts/emu_harness/verify_usb_charge_log_emu.mjs`, `emulator-only`)

```text
[PASS] 1. RAM write-probe: 0xa2682ce8 (and cached 0x62682ce8) starts 0 and untouched across LV/menu/S1/S2/play (emulator-only)
[PASS] 2. Live BCHK_MAIN + vbat + silent chip (enBoot=0): gate closed pre-READY, en=1 reads vbat via 0x6005f444(1) (0000 live, 0356 stubbed, ffff when PER_ADCONV suspended) & I2C timeout returns cleanly (if=2, ffff), en=0 skips vbat+I2C (if=0), rate-limited >=10s, Storage+MTP buffered in RAM and flushed post-disconnect (emulator-only)
[PASS] 3. Missing EM10MOD/ folder: silent stock behaviour, open_fail counted, no crash (emulator-only)
[PASS] 4. File size cap: stops cleanly at 65,536 B without appending further (emulator-only)
ALL feature_usb_charge_log om-emu checks PASSED (emulator-only).
```

#### 11.4 Section gate, image store, frozen layout, repo guard, fixed RAM, and release audits

```text
[PASS] 36 gate templates: stock bytes match firmware, closed path == stock control flow
[PASS] negative: ungated later-section hook and transitive reach are refused
[PASS] negative: pool exhaustion, template mismatch, stale relocation-window edit; v2 gate rank OK
ok   refused: latch in the blob (test1 form)
ok   refused: absolute store, cached
ok   refused: absolute store, uncached alias
ok   refused: store through aN, displacement
ok   allowed: heap P (uncached, above the image)
ok   allowed: read from the image
ok   allowed: aN reloaded before the store
ok   allowed: stack store
PASS
PASS v0.4.0: 79 edits identical (feature_art_ux excluded)
PASS v0.4.1: 89 edits identical (feature_art_ux excluded)
repository guard: PASS (438 tracked files)
repository guard selftest: PASS
PASS legacy xpan: 488 edits pass both audits
PASS legacy xpan: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 xpan: 505 edits pass both audits
PASS v2 xpan: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 xpan test-v2 stack: 512 edits pass both audits
PASS v2 xpan test-v2 stack: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 xpan+border: 519 edits pass both audits
PASS v2 xpan+border: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 movie_rate full-ux: 352 edits pass both audits
PASS v2 movie_rate full-art: 347 edits pass both audits
PASS v2 movie_rate + every flag: 523 edits pass both audits
PASS v2 movie_rate + every flag: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 rc5 flags + crash_log: 356 edits pass both audits
PASS v2 every flag + crash_log: 526 edits pass both audits
PASS v2 every flag + crash_log: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 rc5 flags + crash_log + border: 527 edits pass both audits
PASS v2 rc5 flags + crash_log + border: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 full set + border + ir_swap + rs_probe: 536 edits pass both audits
PASS v2 full set + border + ir_swap + rs_probe: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.0 defaults full-ux: 526 edits pass both audits
PASS v2 v0.5.0 defaults full-ux: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.0 defaults full-art: 521 edits pass both audits
PASS v2 v0.5.0 defaults full-art: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.0 defaults + panapring: 545 edits pass both audits
PASS v2 v0.5.0 defaults + panapring: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.0 defaults + screenshot: 581 edits pass both audits
PASS v2 v0.5.0 defaults + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.0 defaults + lens_corr: 559 edits pass both audits
PASS v2 v0.5.0 defaults + lens_corr: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.1 options + panapring + lens_corr + screenshot: 631 edits pass both audits
PASS v2 v0.5.1 options + panapring + lens_corr + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.2 defaults + lens_corr + screenshot: 698 edits pass both audits
PASS v2 v0.5.2 defaults + lens_corr + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.2 experimental + lens_corr + screenshot: 835 edits pass both audits
PASS v2 v0.5.2 experimental + lens_corr + screenshot: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.2 defaults + usb_charge_log: 648 edits pass both audits
PASS v2 v0.5.2 defaults + usb_charge_log: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.2 defaults + usb_charge_log + trace: 649 edits pass both audits
PASS v2 v0.5.2 defaults + usb_charge_log + trace: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.2 defaults + usb_live: 649 edits pass both audits
PASS v2 v0.5.2 defaults + usb_live: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS v2 v0.5.2 defaults + usb_live + usb_charge_log: 653 edits pass both audits
PASS v2 v0.5.2 defaults + usb_live + usb_charge_log: 12 SCP tile / LV icon / AF frame sites registered and each required
PASS legacy crash_log: 331 edits pass both audits
PASS legacy movie_rate: refused as a fit error (release says so)
PASS negative: unregistered site refused
PASS negative: movie_rate window is exactly 5 B
PASS negative 3: overlapping fixed RAM refused at build time
```

#### 11.5 What remains `emulator-only` / not yet `camera-tested`

- Real-camera `EM10MOD/USBLIVE.ON` open with `"C:\\EM10MOD\\USBLIVE.ON "` on FAT32 and exFAT SD cards.
- Real-camera BC1.2 wall adapter (`src == 4`) plug-in, power-on with cable, Play/Shoot/HDMI transitions, unplug (no power-off), and power-off handover to stock off-charging (`SubAppStateCharge`).
- Real-camera data cable into a computer (including BC1.2 CDP ports) confirming stock USB menu / Storage / MTP behavior.
- Real-camera `vbat` 10-bit ADC readings in `# usbchg v2` under idle, live view, and off-charging.

## Part B design decisions (review of the tracing at `e9808ef`, 2026-12-26)
These replace the work order where they differ. All of it is `analysis/guess` until tested.

1. **Controller** runs in the existing `BCHK_MAIN` tick, **before** the stock state machine `0x600607fd`, and also when `0xa2715d1e` is 0. It keeps an owner flag
   in its heap block: 1 only while *we* started the charge. It never acts on a charge it doesn't own.
2. **Start:** `0x60060a0c(1)` (layer L1), never L3 or above.
3. **Stop:** if owner, store 0 to `0xa2715d00` and clear owner, then let the stock state machine run in the same tick. Its first guard (`0x6005fd3c`) must
   then zero 0x3E, 0x14 and 0x15. This avoids the 1.5 s wait and the battery level reset of `0x60060a0c(0)`. Prove from every charging sub-state
   that one state-machine call ends with the three zero writes; if any sub-state needs more, say so.
4. **Standby, power-off and firmware update** all send BCHK message 7. Hook that handler (`0x6006119f`) in the same task: if owner, do the stop in 3, call the
   state machine once, then continue as stock. Show for each of the three senders that nothing cuts power or starts flashing before the handler has run.
   If one doesn't wait, add a stop at its entry, or report.
5. **Power-off with the cable in** (`0x60cd5ffb`) sends no message 7. At its entry: if owner, store 0 to `0xa2715d00` and clear owner, without waiting. Stock then starts its own
   charge. Our controller must not touch the permission byte after that.
6. **Paused state machine:** count consecutive ticks with `0xa2715d1e` = 0. At 30, stop as in 3 and call the state machine once from the controller.
7. **Start conditions, all required:** cable present for at least 3 ticks; source type 4, read after that plug-in; `EM10MOD/USBCHG.ON` seen at start-up; battery level 30 or
   higher; camera heat state below 2; no movie; no USB data session; main screen index 2 (shooting), or the USB select menu. If a pointer is null or a value unknown: don't start.
   On unplug, store 0 to `0xa2715d04` so an old 4 can't be reused.
8. **Stop conditions, checked every tick:** any start condition no longer true (except battery level: stop below 5), charge state 1, 4, 5 or 6 outside the first
   40 ticks for state 1 only, more than 30 minutes since the start, or an unreadable charger. After any stop except leaving the shooting screen, stay
   stopped until the cable has been out.
   The missing sensor-overheat signal is accepted: the main heat state and the battery sensor remain.
9. **Freeze:** the 175 s chip timeout is the only protection. Keep Control0 as stock sets it, and log it.
10. **Log:** start and stop reason, owner, heat state, screen index, raw pack voltage. One extra row at each start and stop.
11. **Emulator tests:** each start condition missing in turn, each stop condition in turn, message 7 while charging, power-off hand-over, and a stock charge that the controller
    must leave alone.

Part A keeps its own arming file `EM10MOD/USBLIVE.ON`. A and B must each work without the other.

---

## Pre-implementation Proofs (Part B, settled before writing Part B code)

### Proof (a): Single-call stop of `0x600607fd` across every state/sub-state (`analysis/guess` + `emulator-only` confirmation)

#### Critical discovery in `0x6005fd3c` (`0xa2715d15` selector)
Disassembly of `0x6005fd3c` (the first check entry for outer States `3, 4, 5, 6, 7`):
- `0x6005fd3c`: reads `*(u8*)0xa2715d00`. If non-zero, returns `0` (no event).
- `0x6005fd46`: if `0xa2715d00 == 0`, reads `*(u8*)0xa2715d15`:
  - `0xa2715d15 == 1` -> returns **Event `3`**.
  - `0xa2715d15 != 1` -> returns **Event `12`**.
- On every charge start (`State 1 -> 2`), `0x600601e4` calls `0x600608f3`, which explicitly **clears `0xa2715d15 = 0` and `0xa2715d16 = 0`**. In stock firmware, only `0x60060a0c(0) -> 0x60060966 -> 0x6006092a` sets `0xa2715d15 = (0x60116927(0x400) == 0 ? 1 : 0)`.
- **Consequence:**
  - Clearing **only** `0xa2715d00 = 0` (leaving `0xa2715d15 == 0`) ALWAYS fires **Event `12`**:
    - States `3, 4, 5, 6` (`0x60060343 / 0x60060350 / 0x6006035d / 0x6006036a -> 0x600601a8 -> 0x6006018f`) write **only `0x3E = 0` and `0x14 = 0`** — **`0x15` is NOT zeroed**!
    - State `7` (`0x60060377 -> 0x600601b5`) writes **none** of `0x3E`, `0x14`, `0x15` (leaving `0x15 = 8344` from `0x6006016a`).
  - Storing **`1` to `0xa2715d15`** (stock's own Event-3 selector) **before** clearing `0xa2715d00 = 0` ALWAYS fires **Event `3`**, which in **every** outer state `3..7` invokes **`0x600600e3 -> 0x600600f0`** (`0x3E = 0`, `0x14 = 0`, `0x15 = 0`) + **`0x600601b5`** (`0xa2715cfc = 1`, `0xa2715cfe = 0`, `0xa2715d02 = 2`, `0xa2715d13 = 0`) and returns `1`.
  - Side-effect check on all 6 ROM xrefs of `0xa2715d15`: `0x6005fd48` (read in `0x6005fd3c`), `0x60060835` (read in `0x60060829` gated on `0xa2715d16 == 1 && 0xa2715d15 == 1`, cleared by `0x600608f3`), `0x600608f6` (clear to 0), `0x60060938`/`0x60060943` (`0x6006092a`), `0x613c4519` (debug shell). Clearing `0xa2715d15 = 0` once `0x600607fd` returns to State `1` leaves zero residual state difference vs stock.

#### Exhaustive outer check table (`0x600bb908`, 17 entries) & sub-state tables (`0x600bb990`, `0x600bb9b8`)
`0x600607fd` loops `d3 = 0..16`, re-reading live `*(u16*)0xa2715cfc` on each iteration, calling `0x600606ef(d3, state)` and returning immediately when `d0 == 1` (continuing to `d3 + 1` when `d0 == 2`).

| Table idx & addr | Outer state / subs | Check fn | With `0xa2715d15=1, 0xa2715d00=0` | Action & `0x60060b88` writes in 1 call | End state & return |
|---|---|---|---|---|---|
| `[0] 0x600bb908` | `1` (Idle) | `0x6005fcd4` | Returns Event `2` (`0x600bba1c`) | `0x60060208` -> `0x600608ea(0)` (no I2C; charging never started) | `(1, 0)`, ret `1` |
| `[1] 0x600bb910` | `2` (Init, transient) | `0x6005fcfa` | Writes init regs, Event `4` (`0x600bba8c`) -> `0x6006021b` sets `(3,1)`, ret `2`; **same call** immediately hits `[2]` (`0x6005fd3c`) -> Event `3` | Init writes then `0x6006022c -> 0x600600e3 -> 0x600600f0`: **`0x3E=0, 0x14=0, 0x15=0`** + `0x600601b5` | `(1, 0)`, `chg=2`, ret `1` |
| `[2] 0x600bb918` | `3` (all subs `1, 2, 3`) | `0x6005fd3c` | Checked **first** (before `[3] 0x6005fd58` & `[4] fn=0` sub-SM `0x600bb990`); Event `3` (`0x600bbae4`) | `0x6006022c -> 0x600600e3 -> 0x600600f0`: **`0x3E=0, 0x14=0, 0x15=0`** + `0x600601b5` | `(1, 0)`, `chg=2`, ret `1` |
| `[3..4] 0x600bb920..28` | `3` (`sub 1..3`) | `0x6005fd58`, `NULL` | Unreachable when `0xa2715d00 == 0` (`[2]` already returned `1`) | — | — |
| `[5] 0x600bb930` | `4` (Config, transient) | `0x6005fd3c` | Checked **first** (before `[6] 0x6005fd7f` & `[7] 0x6005fdd5`); Event `3` (`0x600bbb44`) | `0x60060329 -> 0x600600e3 -> 0x600600f0`: **`0x3E=0, 0x14=0, 0x15=0`** + `0x600601b5` (overwrites matrix `next_state=4` -> `1`) | `(1, 0)`, `chg=2`, ret `1` |
| `[6..7] 0x600bb938..40` | `4` | `0x6005fd7f`, `0x6005fdd5` | Unreachable when `0xa2715d00 == 0` (`[5]` already returned `1`) | — | — |
| `[8] 0x600bb948` | `5` (all subs `4, 5, 6, 7, 8, 9, 10, 11`) | `0x6005fd3c` | Checked **first** (before `[9] 0x6005fe30`, `[10] 0x6005fd58`, `[11] 0x6005fe10`, and `[12] fn=0` sub-SM `0x600bb9b8`); Event `3` (`0x600bbba4`) | `0x60060239 -> 0x600600e3 -> 0x600600f0`: **`0x3E=0, 0x14=0, 0x15=0`** + `0x600601b5` | `(1, 0)`, `chg=2`, ret `1` |
| `[9..12] 0x600bb950..68` | `5` (`sub 4..11`) | `0x6005fe30`, `0x6005fd58`, `0x6005fe10`, `NULL` | Unreachable when `0xa2715d00 == 0` (`[8]` already returned `1`) | — | — |
| `[13] 0x600bb970` | `6` (Full) | `0x6005fd3c` | Checked **first** (before `[14] 0x6005fcd4`); Event `3` (`0x600bbc04`) | `0x60060336 -> 0x600600e3 -> 0x600600f0`: **`0x3E=0, 0x14=0, 0x15=0`** + `0x600601b5` | `(1, 0)`, `chg=2`, ret `1` |
| `[14] 0x600bb978` | `6` | `0x6005fcd4` | Unreachable when `0xa2715d00 == 0` (`[13]` already returned `1`) | — | — |
| `[15] 0x600bb980` | `7` (Error) | `0x6005fd3c` | Checked **first** (before `[16] 0x6005fe47`); Event `3` (`0x600bbc64`) | `0x600602ff -> 0x600600e3 -> 0x600600f0`: **`0x3E=0, 0x14=0, 0x15=0`** + `0x600601b5` | `(1, 0)`, `chg=2`, ret `1` |
| `[16] 0x600bb988` | `7` | `0x6005fe47` | Unreachable when `0xa2715d00 == 0` (`[15]` already returned `1`) | — | — |

- **Pending transitions:** `0x600607fd` has no separate pending-transition queue (`0x600606e9`/`0x600606ec` are `retf [],0` no-ops; every transition writes `0xa2715cfc`/`0xa2715cfe` synchronously inside `0x60060638`/`0x60060714`/`0x6006015b`). Any multi-step chain returning `2` (`1 -> 2 -> 3/1 -> 3/2`, `3/3 -> 4 -> 5/4 -> 5/5`) finishes inside the single `BCHK_MAIN` call, and `BCHK_MAIN` is single-threaded so our controller runs strictly between calls. Even if entered directly in a transient state (`(2,0)`, `(3,1)`, `(4,0)`, `(5,4)`, `(5,8)`, `(5,10)`), one call with `0xa2715d15=1, 0xa2715d00=0` ends with `W(0x3e=0), W(0x14=0), W(0x15=0)` and `(1,0)`.

#### `om-emu` confirmation recording `0x60060b88` calls (`emulator-only`)
Spying `0x60060b88` (`ret [d2,d3,a2],28`) on stock E140 across all 16 `(state, sub)` combinations confirmed the static proof verbatim:
```text
=== Case A: 0xa2715d00=0 ONLY (0xa2715d15=0, stock value while charging) ===
  (1,0) -> end=(1,0) chg=3 pend=0 | (none)
  (2,0) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x3f=448), W(0x3b=448), W(0x15=8344), W(0x3e=0), W(0x14=0)
  (3,1)..(3,3), (4,0), (5,4)..(5,11), (6,0) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0)   [0x15 NOT ZEROED]
  (7,0) -> end=(1,0) chg=2 pend=0 | (none)                                                      [NONE ZEROED]

=== Case B: 0xa2715d15=1 then 0xa2715d00=0 ===
  (1,0) -> end=(1,0) chg=3 pend=0 | (none)
  (2,0) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x3f=448), W(0x3b=448), W(0x15=8344), W(0x3e=0), W(0x14=0), W(0x15=0)
  (3,1) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x15=0)
  (3,2) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x15=0)
  (3,3) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x15=0)
  (4,0) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x15=0)
  (5,4)..(5,11) (all 8) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x15=0)
  (6,0) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x15=0)
  (7,0) -> end=(1,0) chg=2 pend=0 | W(0x3e=0), W(0x14=0), W(0x15=0)

=== Case C: Pending transition (start from (1,0) perm=1 -> 1 tick -> stop with d15=1, perm=0 -> 1 tick) ===
  start (1,0) perm=1 -> end=(3,3) chg=5 d15=0 | W(0x3e=0), W(0x14=0), W(0x3f=448), W(0x3b=448), W(0x15=8344), W(0x3c=899), W(0x3d=40960), W(0x3e=0), W(0x14=0), W(0x15=8344)
  stop  (3,3) d15=1,perm=0 -> end=(1,0) chg=2 | W(0x3e=0), W(0x14=0), W(0x15=0)
```
**Conclusion for Proof (a):** Settled. Part B's stop routine MUST write `*(u8*)0xa2715d15 = 1` AND `*(u8*)0xa2715d00 = 0` (then clear `0xa2715d15 = 0` once `0x600607fd` completes), guaranteeing that a single stock `0x600607fd` call writes `0x3E = 0`, `0x14 = 0`, `0x15 = 0` via `0x600600f0` from every charging state and sub-state with zero direct charger writes.

---

### Proof (b): Every sender of BCHK message 7 waits synchronously until the handler runs (`analysis/guess`)

#### Mechanism (`0x60054b33` `~sync_rpc` + `BCHK_MAIN` `0x600610e0..0x60061217`)
- `*(u16*)0x60040cc2 == 0x000a` (queue ID 10, bit 15 clear -> local path `0x60054b47`).
- `0x60054b33(d0=qid, d1=msg, a0=arg)` allocates a per-call reply mailbox `d2` (`0x60051bad`, `"MBF_QIFIMDF_RES1"`), sends `{reply_qid=d2, tid, msg, arg}` to `qid` via `0x600514b6` (`0x60054ba2`), and **blocks unconditionally** in `0x600513e6(d2, ..., timeout=-1)` (`0x60054bb8`) until the receiver sends the reply on `d2`.
- In `BCHK_MAIN`: msg `7` dispatches at `0x6006116e..0x60061170` -> `0x6006119f` (`clr d0; call 0x60061369,[],0; clr d0; bra 0x600611d4`). Only **after** `0x6006119f..0x600611a6` completes does `0x600611d4..0x600611f3` check `(68,sp) != 0` and call `0x600514b6(reply_qid, ..., -1)` to unblock the sender.

#### All three senders of BCHK message 7 (all 30 ROM xrefs to `0x60040cc2` audited)
1. **Full power-off (`0x60060f2f -> 0x60061398`):** `0x60061398..0x600613a3` calls `0x60054b33(10, 7, 0)` synchronously. Only after it returns does `0x600613b7` send msg `4`, `0x600613ea` call `0x60060829`, and `0x60060f2f` later cut hardware power at `0x60061011 -> 0x47000afc`.
2. **Firmware update (`0x602d8f8b`, `api_firmup.c`):** `0x602d9059..0x602d906a` calls `0x602d8d33(10, 7, 0)` -> `0x602d8d9d` calls `0x60054b33(10, 7, 0)` synchronously. Only after `0x602d8d33` returns `d0 == 0` (`0x602d9072`) does `0x602d907b..0x602d908b` send msg `3` to `*(u16*)0x60040d82` to start flashing.
3. **Standby (`0x6143cafc` / `0x6143cb37`, SRAM-relocated to `0x47000937`):** `0x6143cb33..0x6143cb3c` calls `dd f7 41 05 19 f0 48` (`0x4700093c + 0x190541f7 = 0x60054b33(10, 7, 0)`) synchronously. Only after it returns does standby shut down peripherals (`0x6143cb43..0x6143cb9f`) and enter the sleep loop (`0x6143cbb0`).
- **Exhaustiveness:** Every other non-debug xref to `0x60040cc2` sends only msg `3`, `4`, `5`, `6`, or `10` (`0x600608ce` msg 10; `0x600613ac` msg 4; `0x602d9039` msg 4; `0x6030649d` msg 5; `0x6030654c/5c` msgs 4/3; `0x60bddd68/92` msgs 4/3; `0x60be04bc` msg 5; `0x60c489bd` msg 5; `0x6143cc81` msg 6; `0x613c3a3f..0x613c418c` serial debug shell).

**Conclusion for Proof (b):** Settled. All three senders block in `0x60054b33` until `BCHK_MAIN`'s msg-7 handler at `0x6006119f` finishes and replies at `0x600611f3`. No separate sender-entry stops are needed for standby, full power-off, or firmware update; hooking `0x6006119f` in `BCHK_MAIN` stops charging and runs `0x600607fd` once before any sender can cut power, enter standby, or start flashing.

---

## Implementation: Part B (`--usb-charge-on`, `port/patches/feature_usb_charge_on/`)

All firmware disassembly arguments below are **`analysis/guess`** and all runtime test results are **`emulator-only`** (`AGENTS.md` Rule 9). Nothing in Part B is `camera-tested` yet; no flashable image has been built and full regression (`test_em10iv_emu.mjs`) was skipped pending assembly review.

### 12. Architecture, hook sites, space, fixed RAM, and load-order argument

- **Build option:** `--usb-charge-on`, **OFF by default** (`port/config/modules.json`, `port/config/e140.json` `usb_charge_on_sites` with `only_with: "feature_usb_charge_on"`, `port/scripts/build_em10iv.py`). Automatically enables `feature_usb_charge_log` (logger v3) and requires layout `v2` + `feature_sec1_ext`. **Independent of Part A (`--usb-live`):** A-only, B-only, and A+B all build and pass independently; all options OFF remain byte-identical to `v0.5.2-test16`.
- **Opt-in file:** `EM10MOD/USBCHG.ON` (opened read-only once at start-up as `"C:\\EM10MOD\\USBCHG.ON "` from `BCHK_MAIN` — a `camera-tested` safe file context — only when `CO_CLOSING == 0`, `MEDIA_STATUS == 0xf000`, `*(u16*)0x6233921c == 0`, and DevLink is idle).
- **Hard limits enforced (updated for Round 1 review R1–R6):**
  - Zero direct charger register writes (only stock `0x600607fd` writes charger registers).
  - Zero changes to stock current, voltage, time, or temperature limits; Control0 (`0x39`) left untouched (`0x1000`, 175 s timeout enabled) and logged in `r39`.
  - Starts ONLY via L1 `0x60060a0c(1)` (called under `bus_lock(0)` after all slow checks and locked re-reads of `CO_CLOSING`, `CO_LATCH`, `0xa2715d1e`, `0xa2715d00`, cable, and source — R4); never calls `0x60060a0c(0)` or L2..L5.
  - Stops ONLY when `CO_OWNER == 1`: stores `1` to `0xa2715d15` (R1 stock Event 3 selector; left set until the next stock start clears it via `0x600608f3`) and `0` to `0xa2715d00`, clears `CO_OWNER = 0`, and in `BCHK_MAIN` unconditionally calls stock `0x600607fd` once inside `usbco_do_stop` regardless of `0xa2715d1e` (R3; zeroing `0x3E`, `0x14`, `0x15` via `0x600600f0`). Never touches any unowned stock charge.
  - At `0x60cd5ffb`, `CO_CLOSING = 1` is set always (even when not owner); message 7 sets `CO_LATCH = 1` even when not owner (R4) and performs zero card or charger I2C reads (R5). While `CO_CLOSING == 1`, the controller writes no stock RAM (including `0xa2715d04` and `0x623392a8`), starts nothing, and the logger does not open the card file. Only an unplug clears `CO_CLOSING`.
  - Refuses to start on any NULL pointer or unknown value.
  - Reserved addresses untouched: fixed RAM `0xa2682cec..0xa2682cff` and hook sites `0x6017430c`, `0x60e96c7f`, `0x60dc9e46`, `0x60e96df9`.

#### 12.1 Hook sites (`analysis/guess`)

| Hook site | Sec | Width | Target (via `reloc1`) | Task | Purpose |
|---|---|---|---|---|---|
| `0x60061026` | 0 | 5 B | `0x600608f3` (Sec 0) | `BCHK_MAIN` | R6: bypasses 8 B wrapper `0x600613f2` (`call 0x600608f3,[],0`), freeing `0x600613f2..0x600613fa` contiguous with `0x600613fa..0x6006140d`. |
| `0x60061119` | 0 | 5 B | `0x60061426` (Sec 0) | `BCHK_MAIN` | R6: widens tick call `call 0x60061426,[],4` -> `call 0x60061426,[],8` so `(4,sp)` holds cmd `{1,0}`. |
| `0x6006112a` | 0 | 5 B | `0x60061426` (Sec 0) | `BCHK_MAIN` | R6: widens second tick call `call 0x60061426,[],4` -> `call 0x60061426,[],8`. |
| `0x60061194` | 0 | 5 B | `0x6006140d` (Sec 0) | `BCHK_MAIN` | Bypasses 8 B wrapper `0x6006143d` (`call 0x6006140d,[],8`), freeing `0x6006143d..0x60061445`. |
| `0x600611a0` | 0 | 5 B | `0x60061434` (Sec 0) | `BCHK_MAIN` | Routes BCHK msg 6/7 (`call 0x60061369,[],0`) through the in-place Sec 0 READY-bit-8 gate at `0x60061434`. |
| `0x600613f2` | 0 | 27 B | *(Sec 0 stock)* | `BCHK_MAIN` | R6: stock-identical closed-gate tick body (`0xa2715d1e==1` -> cmd `{1,0}` via `0x60061324` + `0x600607fd`; `ret [],8`). |
| `0x60061426` | 0 | 14 B | `usbco_tick` (Sec 1 ext) | `BCHK_MAIN` | R6: in-place Sec 0 READY-bit-8 gate (`btst 1,(0xa272e471); beq 0x600613f2; jmp usbco_tick`). Open: runs `usbco_pre_tick` BEFORE `0x600607fd`, then stock `{1,0}` + `0x600607fd` when `en==1`, then `uc_body` (logger v3). |
| `0x60061434` | 0 | 17 B | `usbco_msg7` (Sec 1 ext) | `BCHK_MAIN` | In-place Sec 0 READY-bit-8 gate (`btst 1,(0xa272e471); beq 1f; jmp usbco_msg7; 1: jmp 0x60061369`). On msg 7 (`d0==0`): sets `CO_LATCH=1` even when not owner (R4); if `owner==1` stops charge & calls `0x600607fd` once with zero card/I2C reads (R5), restores `MDR`, tail-jumps `0x60061369(0)`. |
| `0x60cd5ffb` | 6 | 6 B | `usbco_pwroff_cable` (Sec 1 ext) | `CA_MAIN` | Entry of power-off with cable in (sends no msg 7). Under `bus_lock(0)`: always sets `CO_CLOSING=1` (R4); if `owner==1` clears `owner=0`, sets `CO_LATCH=1`, `0xa2715d15=1`, `0xa2715d00=0` without waiting; executes displaced `mov 0x60f32d0b,a0` and jumps to `0x60cd6001`. |

#### 12.2 Section, space, and fixed RAM budget

- **Section 1 extension (allocated dynamically via `reloc1`, zero fixed addresses, zero image stores, zero `clr aN`):**
  - `feature_usb_charge_on`: **1,828 B** (`0x60214530` in B-only; `0x602147b0` in A+B).
  - `feature_usb_charge_log` (v3 mode with Part B): **1,560 B** (`0x60213f10` in B-only; `0x60214190` in A+B). Solo `--usb-charge-log` stays 100% unchanged v2 (`1,340 B`).
  - `feature_usb_live` (Part A, moved to 2 B fixed RAM): **620 B** (`0x60211000` in A-only and A+B).
- **Stock sites modified:** 83 B in Sec 0 (`0x60061026` 5 B, `0x60061119` 5 B, `0x6006112a` 5 B, `0x60061194` 5 B, `0x600611a0` 5 B, `0x600613f2` 27 B, `0x60061426` 14 B, `0x60061434` 17 B), 6 B in Sec 6 (`0x60cd5ffb`).
- **Fixed RAM:** **0 extra bytes** for `feature_usb_charge_on`. All Part B state (owner, opt-in, latch, closing, timers, insertion totals, counters — 36 B at offsets `3456..3491`) lives inside the existing 4,096 B heap block pointed to by `feature_usb_charge_log`'s `USBCHG_STP` (`0xa2682ce8..0xa2682ceb`). Part A (`feature_usb_live`) sits in `0xa2682ce6..0xa2682ce7`. Every USB module sits strictly inside `0xa2682cdc..0xa2682ceb`, leaving reserved `0xa2682cec..0xa2682cff` completely untouched.
- **Log v3 (`# usbchg v3`, 31 columns):** appends `own rsn ht scr` (using the 4 unused bytes `52..55` inside each 56 B ring record) alongside existing `vbat` and `r39`, fixes `ca` to read live `SubAppStatePc`/`SubApp` `+172`, skips card opens while `CO_CLOSING == 1` (R5), and emits one extra forced row on every start (`rsn=01`) and stop (`rsn=02..12`) without perturbing the 10 s periodic cadence.

#### 12.3 Load-order argument (Hard Rule 5, `analysis/guess`)

E140 loads sections strictly in order `1, 2, 3, 4, 5, 6, 7, 8, 9`.
1. **Sec 0 sites (`0x60061026`, `0x60061119`, `0x6006112a`, `0x60061194`, `0x600611a0`, `0x600613f2`, `0x60061426`, `0x60061434`) -> Sec 1 ext:** Both Sec 0 -> Sec 1 ext transfers (`0x60061426 -> usbco_tick` and `0x60061434 -> usbco_msg7`) are guarded by **in-place Sec 0 READY-bit-8 gates** (`btst 1,(0xa272e471); beq ...; jmp ...`) sitting in Sec 0 itself (`gate_sec = 0 <= site_sec = 0`). Before Sec 1 ext is copied (`0xa272e471` bit 0 == 0), `0x60061434` jumps directly to stock `0x60061369` and `0x60061426` branches to `0x600613f2` running stock `{1,0}` + `0x600607fd` with zero Sec 1 references.
2. **Sec 6 site (`0x60cd5ffb`) -> Sec 1 ext (`usbco_pwroff_cable`):** `target_sec = 1 <= site_sec = 6` (backward crossing; Sec 1 is already copied long before Sec 6 loads). Everything reachable from `usbco_pwroff_cable` stays in Sec 0, Sec 1 ext, or Sec 6 (`0x60f32d0b`, `0x60cd6001`). Verified by `section_gate.reach_audit`.

#### 12.4 Table of every start and stop condition

| Type | Condition | E140 address / check | Latch? | Log `rsn` | `om-emu` test (`verify_usb_charge_on_emu.mjs`) |
|---|---|---|---|---|---|
| **Start** | Opt-in file `EM10MOD/USBCHG.ON` present at boot | One-shot `fopen("C:\\EM10MOD\\USBCHG.ON ", "rb")` in `BCHK_MAIN` (skipped while `CO_CLOSING != 0`) -> `CO_OPTIN == 1` | — | `01` | Test 2 (absent), Test 3 (FAT32), Test 6 D4a (power-off during fopen), Test 9 (exFAT 64 GiB) |
| **Start** | Cable present `>= 3` consecutive ticks | `0x60116927(0x400) == 0` -> `CO_CABLE_TICKS >= 3` | — | `01` | Test 3 A1–A2 (absent, ticks 1–2 no start, tick 3 starts) |
| **Start** | Source type `4` read after plug-in | `*(u16*)0xa2715d04 == 4` (zeroed on unplug when not closing; one-shot `0x60060aa5` if `0` and PHY unprobed) | — | `01` | Test 3 A1, A3 (`0/2/3/5`), A3b (fresh probe), Test 6 D4b (power-off during probe) |
| **Start** | Battery level `>= 30` (known stock value) | `*(u16*)0xa2715cc2 ∈ {30, 60, 100}` (refuses `0, 1, 5, 29, 99, 101, 0xffff`) | — | `01` | Test 3 A4 (`0/1/5/29/99/101/0xffff` refused; `30` starts) |
| **Start** | Camera heat state `< 2` | `*(u16*)0xa2716006 < 2` (`0` or `1`) | — | `01` | Test 3 A5 (`2/3/4/0xffff` refused) |
| **Start** | No movie recording | `*(u32*)0x61fa74fc < 34 && ∉ {15..18}` and `*(u32*)(obj+172) != 0x5306` | — | `01` | Test 3 A6 (`15..18`, unknown `34`, CA `0x5306` refused) |
| **Start** | No USB data session | `*(u16*)0x6233921c == 0`, DevLink bits `1..7 == 0` (`0x61fa90a8`), `pcobj+172 != 0x6003` | — | `01` | Test 3 A7 (`0x6233921c=1`, DevLink busy, `0x6003` refused) |
| **Start** | Main screen Shooting (`idx 2`) or USB select menu (`0x6000`) | `mgr=*(void**)0x6233a3a0 != NULL`, `idx=*(u32*)(mgr+80) < 8`; `idx==2 && obj!=NULL`, OR `pcobj+172==0x6000 && idx!=5` | — | `01` | Test 3 A8 (non-shooting, unknown `8`, NULL `mgr`/`obj` refused), A9 (`0x6000` starts, `0x6003` refused) |
| **Start** | Charger readable, 30-min insertion budget remaining, locked final commit (R4) | Slow checks first (`0x60060b88(2,0x39,19) != 0xffff`, `CO_TOTAL_TICKS < 1800`, `CO_TOTAL_MS < 1800000`), then under `bus_lock(0)` re-read `CO_CLOSING==0`, `CO_LATCH==0`, `0xa2715d1e==1`, `0xa2715d00==0`, cable `==0`, `0xa2715d04==4` -> set `CO_OWNER=1` & call `0x60060a0c(1)` | — | `01` | Test 3 A10, Test 6 D3/D4a–c (power-off during each slow start check), Test 7 (stock charge untouched) |
| **Stop** | Unplug | `0x60116927(0x400) != 0` -> stops via `usbco_do_stop` (R1/R3), clears `CO_CLOSING`, `CO_LATCH`, `CO_TOTAL_TICKS`, `CO_TOTAL_MS`; if not closing zeroes `0xa2715d04=0` & `0x623392a8=0` | Clears latch & closing | `02` | Test 4 B1 (`0x3E/0x14/0x15=0`, `0xa2715d04=0`), Test 6 D3 |
| **Stop** | Source type `!= 4` | `*(u16*)0xa2715d04 != 4` | Yes | `03` | Test 4 B2 (stops, latches until unplug) |
| **Stop** | Battery level `< 5` or `> 100` | `*(u16*)0xa2715cc2 < 5 \|\| > 100` (`5` continues!) | Yes | `04` | Test 4 B3 (`5` continues; `1` stops & latches) |
| **Stop** | Camera heat warning | `*(u16*)0xa2716006 >= 2` | Yes | `05` | Test 4 B4 |
| **Stop** | Movie recording / unknown seq | `*(u32*)0x61fa74fc ∈ {15..18}` or `>= 34` or CA `0x5306` | Yes | `06` | Test 4 B5 |
| **Stop** | USB data session | `*(u16*)0x6233921c != 0` or DevLink busy or `pcobj+172 == 0x6003` | Yes | `07` | Test 4 B6 |
| **Stop** | Leaving shooting / USB select screen | Valid `mgr != NULL, idx < 8`, neither `idx==2` nor `0x6000`; banks elapsed ms into `CO_TOTAL_MS` (R2) | **No** | `08` | Test 4 B7 (`idx=3` stops with `CO_LATCH=0`; returning to `2` restarts without unplug) |
| **Stop** | NULL pointer / unknown screen index | `mgr == NULL` or `idx >= 8` or (`idx == 2 && obj == NULL`) | Yes | `12` | Test 4 B8 (NULL `mgr` stops & latches) |
| **Stop** | Charge state `4` (Full) | `*(u16*)0xa2715d02 == 4` | Yes | `09` | Test 4 B9 (`chg=4`) |
| **Stop** | Charge state `5` (Temperature) | `*(u16*)0xa2715d02 == 5` | Yes | `0a` | Test 4 B9 (`chg=5`) |
| **Stop** | Charge state `6` (Error) or unknown `chg` | `*(u16*)0xa2715d02 == 6` or `∉ {1..6}` | Yes | `0b` | Test 4 B9 (`chg=6`, `chg=9`) |
| **Stop** | Charge state `1` (NTC open) after 40 ticks | `*(u16*)0xa2715d02 == 1 && CO_CHG_TICKS > 40` (per-start counter, reset on each start — R2) | Yes | `0c` | Test 4 B10 (tick 40 continues, tick 41 stops), Test 4 B11 (resets per visit) |
| **Stop** | `> 30` minutes total per cable insertion (R2) | `CO_TOTAL_TICKS > 1800` (paused ticks included) or `CO_TOTAL_MS + (now_ms - CO_START_MS) >= 1800000`, reset only on unplug | Yes | `0d` | Test 4 B11 & B11b (30 min ticks & ms split across 3 visits to shooting screen) |
| **Stop** | Unreadable charger (also tested with `en` `1->0` mid-tick, R3) | `0x60060b88(2, 0x39, 19) == 0xffff` (every `BCHK_MAIN` stop runs `0x600607fd` inside `usbco_do_stop` regardless of `0xa2715d1e`) | Yes | `0e` | Test 4 B12, Test 4 B14 (R3 `en 1->0` mid-tick + R1 `0xa2715d15` cleared on next start) |
| **Stop** | Paused SM `>= 30` consecutive ticks | `*(u8*)0xa2715d1e == 0` for 30 ticks -> `usbco_do_stop` runs `0x600607fd()` | Yes | `0f` | Test 4 B13 (ticks 1–29 continue, tick 30 stops & zeroes regs) |
| **Stop** | BCHK message 7 (standby / power-off / firmup) | `0x600611a0 -> 0x60061434 -> usbco_msg7`: sets `CO_LATCH=1` even when not owner (R4); if owner runs `usbco_do_stop` + `0x600607fd()` with zero card/I2C reads (R5), keeps forced row for a later tick | Yes | `10` | Test 5 (owned + unowned latch, zero card/I2C reads, deferred log row, msg 6 untouched) |
| **Stop** | Power-off with cable in | `0x60cd5ffb -> usbco_pwroff_cable`: under `bus_lock(0)` always sets `CO_CLOSING=1` (R4); if owner clears `owner=0`, sets `CO_LATCH=1`, `0xa2715d15=1`, `0xa2715d00=0` without waiting; logger skips card opens while closing (R5) | Yes (+ `CO_CLOSING`) | `11` | Test 6 D1–D3 (hand-over with & without tick in between -> stock charge keeps running; closing when unowned; zero card opens) |

---

### 13. Part B verification results (verbatim, `emulator-only` / host audits)

All checks below ran on commits `7e143ae`..`8f3e354` (`agy/usb-charge-on`, after Round 1 review fixes R1–R6). Full regression (`test_em10iv_emu.mjs`) was NOT run per instructions.

#### 13.1 Part B Decision 11 + Round 1 verifier (`node port/scripts/emu_harness/verify_usb_charge_on_emu.mjs`, `emulator-only`)

```text
[PASS] 1. R6 Section 0 READY-bit-8 gates (0x60061426 tick & 0x60061434 msg 6/7): closed-gate tick matches stock ({1,0} + 0x600607fd) (emulator-only)
[PASS] 2. Missing EM10MOD/USBCHG.ON: CO_OPTIN=2, refuses to start with all other conditions valid (emulator-only)
[PASS] 3. Start conditions (B-only): every Decision 7 guard, NULL/unknown refusal, fresh probe & USB select menu verified (emulator-only)
[PASS] 4. Stop conditions (B-only): all 16 stops (incl. R3 en 1->0 mid-tick & R1 d15) zero 0x3E/0x14/0x15 in 1 SM call (emulator-only)
[PASS] 5. BCHK message 7 (B-only): R4 latch when unowned, R5 zero card/I2C reads, deferred row logged later (emulator-only)
[PASS] 6. Power-off handover & R4/R5 (B-only): with/without tick in between, closing when unowned, zero card opens, & power-off during all 3 slow start checks (emulator-only)
[PASS] 7. Unowned stock charge (B-only): untouched by every stop condition, pause, msg 7, 0x60cd5ffb, and unplug (emulator-only)
[PASS] 8. Log v3 (B-only): 61 rows, 31 cols, header # usbchg v3, vbat/r39/own/ht/scr + all 18 reason codes 01..12 logged (emulator-only)
[PASS] 3. Start conditions (A+B): every Decision 7 guard, NULL/unknown refusal, fresh probe & USB select menu verified (emulator-only)
[PASS] 4. Stop conditions (A+B): all 16 stops (incl. R3 en 1->0 mid-tick & R1 d15) zero 0x3E/0x14/0x15 in 1 SM call (emulator-only)
[PASS] 5. BCHK message 7 (A+B): R4 latch when unowned, R5 zero card/I2C reads, deferred row logged later (emulator-only)
[PASS] 6. Power-off handover & R4/R5 (A+B): with/without tick in between, closing when unowned, zero card opens, & power-off during all 3 slow start checks (emulator-only)
[PASS] 7. Unowned stock charge (A+B): untouched by every stop condition, pause, msg 7, 0x60cd5ffb, and unplug (emulator-only)
[PASS] 8. Log v3 (A+B): 61 rows, 31 cols, header # usbchg v3, vbat/r39/own/ht/scr + all 18 reason codes 01..12 logged (emulator-only)
[PASS] 9. exFAT (64 GiB SDXC): BCHK_MAIN finds EM10MOD/USBCHG.ON -> CO_OPTIN=1 (emulator-only)
ALL feature_usb_charge_on om-emu checks PASSED (emulator-only).
```

#### 13.2 Existing modules' & combined tests (`verify_combined_test1_emu.mjs`, `verify_usb_live_emu.mjs`, `verify_usb_charge_log_emu.mjs`, `emulator-only`)

```text
BUILT combined v0.0.0-autotest1: 56 modules, 853 edits
[PASS] Combined emu (--usb-charge-log + --trace): TR_PTR=0xa1e39340 USBCHG_STP=0xa1e69640 USBCHG.TXT=4 rows (wr_ok=4) TRACE.TXT=15 raw + 22 ca (END ok), 0 strict/loaded/ungated findings (emulator-only)
ALL COMBINED TEST1 EMU CHECKS PASSED (emulator-only)
[PASS] 1. RAM write-probe: 0xa2682ce6..0xa2682ce7 (and cached 0x62682ce6..e7) starts 0 and untouched across LV/menu/S1/S2/play (emulator-only)
[PASS] 2. Without EM10MOD/USBLIVE.ON: source stub 0, 1, 3 all stay 100% stock on plug, unplug, isUsbConnected, and boot-with-cable (emulator-only)
[PASS] 3. With EM10MOD/USBLIVE.ON: raw=0/1 stock, raw=3 skips USB menu (0x60116927 untouched, isUsbConnected(0)==1 for power-off, (1)==0 for UI), 2nd call cached, USB IP active safe, unplug suppresses event 8 in Shoot & emits in Misc/Charge, stale 0xa2715d04==4 beaten by fresh check, power-on with cable works for raw=0/1/3 (emulator-only)
[PASS] 4. exFAT (64 GiB SDXC): sd_gate finds EM10MOD/USBLIVE.ON -> UL_OPTIN=1 (emulator-only)
ALL feature_usb_live om-emu checks PASSED (emulator-only).
[PASS] 1. RAM write-probe: 0xa2682ce8 (and cached 0x62682ce8) starts 0 and untouched across LV/menu/S1/S2/play (emulator-only)
[PASS] 2. Live BCHK_MAIN + vbat + silent chip (enBoot=0): gate closed pre-READY, en=1 reads vbat via 0x6005f444(1) (0000 live, 0356 stubbed, ffff when PER_ADCONV suspended) & I2C timeout returns cleanly (if=2, ffff), en=0 skips vbat+I2C (if=0), rate-limited >=10s, Storage+MTP buffered in RAM and flushed post-disconnect (emulator-only)
[PASS] 3. Missing EM10MOD/ folder: silent stock behaviour, open_fail counted, no crash (emulator-only)
[PASS] 4. File size cap: stops cleanly at 65,536 B without appending further (emulator-only)
ALL feature_usb_charge_log om-emu checks PASSED (emulator-only).
```

#### 13.3 Build matrix, OFF byte-identical, fixed RAM, and host audits

```text
OFF byte-identical vs port/releases/v0.5.2-test16/edits.json: PASS (848 edits, 0x100 sha256=62f3bca31af9eff26d555fbc4b0d7fc195173eae35869211f1fc39f4da5ca4f2)
FIXED_RAM_RANGES declared across port/patches:
  feature_crash_log ['0xa2ae8100..0xa2aea5b3 (9396 B)']
  feature_lens_corr ['0xa2682cd8..0xa2682cd8 (1 B)']
  feature_screenshot ['0xa2682cdc..0xa2682cdf (4 B)']
  feature_trace ['0xa2682ce0..0xa2682ce5 (6 B)']
  feature_usb_charge_log ['0xa2682ce8..0xa2682ceb (4 B)']
  feature_usb_live ['0xa2682ce6..0xa2682ce7 (2 B)']
A only: edits=644 ul=620B@0x60211000 cl=- co=-
B only: edits=650 ul=- cl=1560B@0x60213f10 co=1828B@0x60214530
A+B: edits=655 ul=620B@0x60211000 cl=1560B@0x60214190 co=1828B@0x602147b0
[PASS] 36 gate templates: stock bytes match firmware, closed path == stock control flow
[PASS] negative: ungated later-section hook and transitive reach are refused
[PASS] negative: pool exhaustion, template mismatch, stale relocation-window edit; v2 gate rank OK
ok   refused: latch in the blob (test1 form)
ok   refused: absolute store, cached
ok   refused: absolute store, uncached alias
ok   refused: store through aN, displacement
ok   allowed: heap P (uncached, above the image)
ok   allowed: read from the image
ok   allowed: aN reloaded before the store
ok   allowed: stack store
PASS
PASS v0.4.0: 79 edits identical (feature_art_ux excluded)
PASS v0.4.1: 89 edits identical (feature_art_ux excluded)
repository guard: PASS (441 tracked files)
repository guard selftest: PASS
PASS v2 v0.5.2 defaults + usb_charge_log: 648 edits pass both audits
PASS v2 v0.5.2 defaults + usb_charge_log + trace: 649 edits pass both audits
PASS v2 v0.5.2 defaults + usb_live: 649 edits pass both audits
PASS v2 v0.5.2 defaults + usb_live + usb_charge_log: 653 edits pass both audits
PASS v2 v0.5.2 defaults + usb_charge_on (B only): 655 edits pass both audits
PASS v2 v0.5.2 defaults + usb_live + usb_charge_on (A+B): 660 edits pass both audits
PASS legacy crash_log: 331 edits pass both audits
PASS legacy movie_rate: refused as a fit error (release says so)
PASS negative: unregistered site refused
PASS negative: movie_rate window is exactly 5 B
PASS negative 3: overlapping fixed RAM refused at build time
```

#### 13.4 What remains `emulator-only` / NOT yet `camera-tested`

- Real-camera hardware charging while camera is powered on (actual ISL923x current `0x14`, voltage `0x15`, `0x3E`, `0x4D` status, real `vbat` trend under live view load, and thermal rise of body & battery).
- Real-camera `EM10MOD/USBCHG.ON` and `EM10MOD/USBLIVE.ON` open with trailing space (`"USBCHG.ON "`, `"USBLIVE.ON "`) on FAT32 and exFAT SD cards.
- Real-camera `0x6233a3a0` (`mgr+80` screen index, `mgr+76 -> +172` live `ca` state) and `0x6233a3a8` (`pcobj+172 == 0x6000` USB select menu vs `0x6003` PC session) pointer values.
- Real-camera `0x600607fd` single-tick zeroing (`0x3E=0, 0x14=0, 0x15=0`) on stop, BCHK msg 7 (standby / full power-off), and `0x60cd5ffb` power-off handover to stock off-charging.
- Real-camera data cable into a computer (including BC1.2 CDP ports) confirming stock USB Storage / MTP behavior.

---

### 14. Draft camera test sheet (for after Claude assembly review & full regression)

**Pre-conditions (do NOT flash until Claude reviews assembly and approves a test build):**
- Stock Olympus BLS-50 battery at **50–80 %** charge (so `bat >= 30`, not full, and `vbat` rise is measurable).
- Stock Olympus USB wall adapter + known-good cable.
- Attended test (~10 minutes max); check camera grip/battery door temperature by hand every 2 minutes; **unplug immediately** if unusually warm, flickering, or anything behaves unexpectedly.
- Pre-flight: verify `OK + Power` stock restore card is on hand; ensure `EM10MOD/` exists on the test SD card.

**Test sequence (A+B build, or B-only first on the USB select menu):**
1. **Opt-in OFF baseline (neither `USBLIVE.ON` nor `USBCHG.ON` on card):**
   - Boot camera in P/A/S/M, plug wall adapter -> confirm stock USB menu appears, `EM10MOD/USBCHG.TXT` shows `own=0`, `perm=00`, `r14=0000`. Unplug, power off.
2. **Arm Part B (`EM10MOD/USBCHG.ON`, plus `EM10MOD/USBLIVE.ON` if testing A+B):**
   - Create empty `EM10MOD/USBCHG.ON` (and `EM10MOD/USBLIVE.ON` for live view). Power on in P/A/S/M, wait 5 s.
   - Plug wall adapter -> wait 5 s:
     - With A+B: live view stays active; after ~3 s charging starts (`own=1`, `rsn=01` extra row, `perm=01`, `r14=0320`, `r15=2098`, `r3e=1780`, `r39=1000`).
     - With B-only: USB select menu appears (`ca=6000`), charging starts after ~3 s.
3. **Live view + temperature check (5–8 minutes, attended):**
   - Leave camera in live view with adapter plugged in; hand-check grip & battery door every 2 min.
   - Take 2–3 still photos (`<= 1 s` shutter) -> verify normal focus/capture and charging continues (no 30 s pause stop).
4. **Screen-leave stop & resume (non-latching; 30-minute cap is cumulative per cable insertion, R2):**
   - Press Playback (`Play`) for 5 s -> charging stops (`rsn=08`, `own=0`, `r14=0000`, `r15=0000`, `r3e=0000`).
   - Half-press shutter back to Shooting -> wait 5 s -> charging resumes (`rsn=01`, `own=1`) without unplugging; cumulative charging time continues toward the 30-minute per-insertion cap until unplugged.
5. **Movie recording stop (latching):**
   - Press Movie REC for 5 s, then stop REC -> charging stops (`rsn=06`, `own=0`, `r14=0000`, `r15=0000`, `r3e=0000`) and stays latched off until unplug.
6. **Unplug & replug:**
   - Unplug adapter (no power-off!), wait 5 s, replug -> after ~3 s charging restarts (`rsn=01`, `own=1`) with a fresh 30-minute insertion budget.
7. **Power-off handover to stock off-charging:**
   - While charging (`own=1`), switch camera OFF with adapter still plugged in -> confirm orange charging LED lights up normally (stock `SubAppStateCharge` handover), wait 15 s, unplug (LED turns off), switch ON cleanly. Note: the logger intentionally stops opening the SD card once `0x60cd5ffb` sets `CO_CLOSING` (R5), so no card write occurs during power-off/off-charging.
8. **Computer data cable check (separate short test):**
   - With a real data cable into a Mac/PC: confirm USB menu opens and Storage/MTP mounts normally, and `USBCHG.TXT` buffers during Storage/MTP without corrupting the card.
9. **Post-test log inspection (`EM10MOD/USBCHG.TXT`):**
   - Confirm `# usbchg v3` header, `r39=1000` (Control0 bit 7 = 0 throughout), `vbat` trend while charging vs idle, `ht=00`/`01`, `scr=02` (shooting) / `03` (play), and every logged start/stop reason row (`01`, `08`, `06`, `02`; `11` is intentionally not flushed to card while `CO_CLOSING == 1` per R5, and `10` is only flushed if the camera later wakes from standby) has `r14=0000 r15=0000 r3e=0000` on stop.

## Part B code review, round 1 (`73a3829`, 2026-12-27)
Static review of `usbco.s`; nothing here is `camera-tested`. These replace decisions 1-11 where they differ.

**Approved**
- **R1. Stop selector.** Store 1 to `0xa2715d15`, then 0 to `0xa2715d00`. This replaces decision 3. It is the stock stop's own selector value, and proof (a), case B, shows all three
  zero writes from every charging state. (The value 1 means "cable in", not "cable removed": see `0x6006092a`.) **Don't clear `0xa2715d15` afterwards.** Stock leaves it set until the next
  start clears it (`0x600608f3`), and our late clear could land between the two stores of a stock stop in another task. Remove `CO_NEED_CLR_D15`. First re-check that both
  readers (`0x6005fd48`, `0x60060835`) behave as after a stock stop.
- **R2. The 30 minutes are a total per cable insertion.** Keep a separate total of owned ticks (paused ticks included) and milliseconds, reset only when the cable has been out.
  The 40-tick limit for state 1 keeps its own counter, reset at each start.

**Fixes**
- **R3. Lost stop.** In `BCHK_MAIN`, every stop runs `0x600607fd` once inside `usbco_do_stop`, whatever `0xa2715d1e` is. It has no check of that byte itself, and the 30-tick stop already
  does this. The normal tick may then run it again; from state 1 that writes nothing. Drop the run-now flag. The only stop that can't do this is the power-off hand-over (R4).
- **R4. Start during power-off.** At `0x60cd5ffb`, set a `CO_CLOSING` flag **always**, not only when owner, in the same locked block that clears owner and permission. Message 7 sets the
  latch even when not owner. The start becomes: all slow checks first, then under the same lock re-read closing, latch, `0xa2715d1e`, `0xa2715d00`, cable and source; only then set
  owner and call `0x60060a0c(1)`. Confirm that this call only stores bytes, so it is safe under the lock; if not, report. While closing is set, the controller writes no
  stock RAM (including `0xa2715d04` and `0x623392a8`) and starts nothing. Only an unplug clears closing.
  Also show that `0xa2715d15` = 1 left at this hand-over can't stop or alter the charge stock starts next, both when a tick runs in between and when none does.
- **R5. No card or charger reads in the message 7 handler.** Remove the `uc_body` call there; keep the forced row for a later tick. While closing is set, the logger doesn't open the card file.
- **R6. Closed gate equals stock.** Before Sec 1 is ready, the tick must still send `{1,0}` (`0x600613fa` in stock). Look for room in proven loaded Sec 0 bytes. If there is none, keep the current
  code, say so here, and show how many ticks can run before the gate opens.

**Tests to add:** a stop with `0xa2715d1e` going 1 to 0 between the check and the state machine; power-off arriving during each slow start check; hand-over with and without a tick
in between, then a stock charge that must keep running; message 7 with no file or I2C read calls; 30 minutes split over three visits to the shooting screen; closed-gate tick against stock.

### Round 1 pre-fix proofs (R1, R4, R6) (`analysis/guess`)

All addresses below are E140 v1.1 runtime addresses verified by disassembly (`fw.py func`/`xref` and `mn10300-elf-objdump`).

#### 1. R1 check: both readers of `0xa2715d15` (`0x6005fd48`, `0x60060835`) behave as after a stock stop

All 6 ROM xrefs to `0xa2715d15` and all 5 ROM xrefs to `0xa2715d16`:
- **Writers of `0xa2715d15`:** `0x600608f6` (`0x600608f3`: clears both `0xa2715d15 = 0` and `0xa2715d16 = 0`; called at boot init `0x600609f4`, charge start `0x600601fe` inside `0x600601e4`, end of `0x60060829` at `0x6006088e`, and `0x600613f2` from `0x60061026`), and `0x60060938`/`0x60060943` (`0x6006092a`, called via `0x60060966` inside stock stop `0x60060a0c(0)`: stores `1` if cable in, `0` if cable out).
- **Writers of `0xa2715d16`:** `0x600608fc` (`0x600608f3`: clears to `0`) and `0x60060954`/`0x6006095f` (`0x6006094a`, called via `0x60060966` inside `0x60060a0c(0)`: stores `1` iff `0xa2715d02 == 4`, else `0`). Part B never calls `0x60060a0c(0)` and never writes `0xa2715d16`, so `0xa2715d16` stays `0` after any Part B start/stop.
- **Non-functional debug print:** `0x613c4517` (`movbu (0xa2715d15),d0; call 0x60022694`) and `0x613c452a` (`0xa2715d16`) in the serial debug shell.
- **Reader 1 (`0x6005fd48` in `0x6005fd3c`):**
  - Only placed in outer check table `0x600bb908` for states `3` (`0x600bb91c`), `4` (`0x600bb934`), `5` (`0x600bb94c`), `6` (`0x600bb974`), `7` (`0x600bb984`). Never called in state `1` (Idle) or `2` (Init).
  - First reads `*(u8*)0xa2715d00` (`0x6005fd3c..0x6005fd44`): if non-zero, returns `0` immediately without reading `0xa2715d15`.
  - Only when `0xa2715d00 == 0`: reads `0xa2715d15` (`0x6005fd46..0x6005fd54`), returning Event `3` if `== 1` (`0x600600e3 -> 0x600600f0` zeroes `0x3E/0x14/0x15` + `0x600601b5` -> state `(1,0)`, `chg=2`, `0xa2715d13=0`) or Event `12` otherwise.
  - Leaving `0xa2715d15 = 1` after a Part B stop matches stock stop-with-cable-in: once `0x600607fd` returns to state `1`, `0x6005fd3c` is not called again until the next charge start, whose `State 1 -> 2` action `0x600601e4` calls `0x600608f3` to clear `0xa2715d15 = 0`.
- **Reader 2 (`0x60060835` in `0x60060829`):**
  - Sole caller: `0x600613ea` inside full power-off `0x60061398` (after sending BCHK msgs `7` and `4`).
  - Checks `*(u8*)0xa2715d16 == 1` **first** (`0x60060829..0x60060831`); if `0`, jumps straight to `0x6006085e` without reading `0xa2715d15`, writes `0x39=0x1000, 0x3C=0x3a3, 0x4E=0x1000, 0x15=8344`, and calls `0x600608f3` (clearing both `0xa2715d15` and `0xa2715d16`).
  - Because `0xa2715d16 == 0` after any Part B stop, `0x60060829` always takes the standard full-reset branch `0x6006085e` — identical to after a stock non-full stop.
- **Result:** **Proven.** Removing `CO_NEED_CLR_D15` and leaving `0xa2715d15 = 1` behaves as after a stock stop at both readers.

#### 2. R4 check A: `0x60060a0c(1)` only stores bytes (safe under `bus_lock(0)`)

Exact instruction path of `0x60060a0c(d0=1)` (`0x60060a0c..0x60060aa5`):
- `0x60060a0c`: `movbu (0xa2715d00),d1`
- `0x60060a12..0x60060a15`: `mov d0,d2; exthu d2; cmp d1,d2; bne 0x60060a1a` (if already `1`, jumps to `0x60060aa1`: `clr d0; ret [d2],20`)
- `0x60060a1a..0x60060a2c`: `cmp 1,d2; bne 0x60060a2e; mov 1,d0; movbu d0,(0xa2715d00); clr d0; call 0x600608ea,[],0; bra 0x60060aa1`
- `0x600608ea..0x600608f3`: `movbu d0,(0xa2715d13); retf [],0`
- Zero waits, zero locks, zero I2C, zero file I/O, zero debug prints — only one byte read (`0xa2715d00`) and at most two byte stores (`0xa2715d00 = 1`, `0xa2715d13 = 0`).
- **Result:** **Proven.** Calling `0x60060a0c(1)` while holding `bus_lock(0)` (`0x6006a932`) is safe.

#### 3. R4 check B: `0xa2715d15 = 1` left at power-off hand-over (`0x60cd5ffb`) cannot stop or alter the next stock charge

At `0x60cd5ffb`, `usbco_on_pwroff` (under `bus_lock(0)`) sets `CO_CLOSING = 1` unconditionally, and if `CO_OWNER == 1` clears `CO_OWNER = 0`, sets `CO_LATCH = 1`, stores `1` to `0xa2715d15`, and stores `0` to `0xa2715d00` without waiting. Stock `0x60cd5ffb` then calls `shutDownBeforeChargeStart(1, 1)` + `changeMediaAutoMount(0)` and enters `SubAppStateCharge` (`0x60cf0763`), which calls `startCharging()` -> `0x60060a0c(1)` (`0xa2715d00 = 1`, `0xa2715d13 = 0`).

- **Case 1 — A `BCHK_MAIN` tick runs in between (`0x60cd5ffb` -> tick -> `0x60060a0c(1)` -> ticks):**
  - On the in-between tick, `CO_CLOSING == 1` and `CO_OWNER == 0`, so Part B writes no stock RAM and starts nothing.
  - Stock `0x600607fd` sees `0xa2715d00 == 0, 0xa2715d15 == 1`: from any state `2..7`, `0x6005fd3c` returns Event `3` -> `0x600600e3` (`0x600600f0` zeroes `0x3E/0x14/0x15` + `0x600601b5` -> `(1,0)`, `chg=2`, `0xa2715d13=0`). `0xa2715d15` remains `1`.
  - Stock `0x60cf0763` calls `0x60060a0c(1)` (`0xa2715d00 = 1`).
  - On the next tick, SM is in state `1`: `[0] 0x6005fcd4` returns Event `1` -> `0x600601e4` calls `0x600608f3`, clearing `0xa2715d15 = 0` and `0xa2715d16 = 0`. Stock charging then runs `1 -> 2 -> 3 -> 4 -> 5` identically to stock.
- **Case 2 — No `BCHK_MAIN` tick runs in between (`0x60cd5ffb` -> `0x60060a0c(1)` -> ticks):**
  - Stock `0x60cf0763` calls `0x60060a0c(1)` before `BCHK_MAIN` ticks: sees `0xa2715d00 == 0 != 1`, stores `0xa2715d00 = 1` and `0xa2715d13 = 0`.
  - If SM was still in state `1`: identical to Case 1 (`0x600601e4 -> 0x600608f3` clears `0xa2715d15 = 0`).
  - If SM was already in state `3`, `4`, or `5` (active charging): `0xa2715d00 == 1`, so `0x6005fd3c` returns `0` at `0x6005fd44` without reading `0xa2715d15`. No other function in `0x600607fd` or its sub-states reads `0xa2715d15`, so `0xa2715d15 = 1` cannot stop or alter current, voltage, temperature, or timeout behavior.
  - Every `SubAppStateCharge` exit (Full `0x60cf0864`, Unplug `0x60cf0b4c`, Power-ON `0x60cf0aef`, Battery-remove `0x60cf0a28`, Error `0x60cf0b9c`) calls `stopCharging()` -> `0x60060a0c(0) -> 0x60060966` (`0x6006092a` + `0x6006094a`), overwriting both `0xa2715d15` and `0xa2715d16` with fresh live values. If full power-off (`0x60061398 -> 0x60060829`) ran without `0x60060a0c(0)`, `0xa2715d16 == 0` forces `0x6006085e` (ignoring `0xa2715d15`) and clears both flags via `0x600608f3`.
  - *(Note unrelated to `0xa2715d15`: in the narrow Case 2 window where SM stayed in state `5` (`0xa2715d02 == 3`) across `0x60cd5ffb` without a tick in between, `0x60060114` will not re-emit `0x040a0075` until the next state change, so `SubAppStateCharge`'s orange LED handler `0x60cf081e` wouldn't get a fresh `ACTIVE` transition event; in practice `shutDownBeforeChargeStart(1,1)` does settings save + display/peripheral shutdown + SD unmount before `0x60cf0763`, and charging itself continues unaffected regardless.)*
- **Result:** **Proven.** `0xa2715d15 = 1` left at `0x60cd5ffb` cannot stop or alter the next stock charge with or without a tick in between.

#### 4. R6 check: room in proven loaded Section 0 bytes for a stock-identical closed tick gate

- Unloaded/forbidden Sec 0 gaps (`0x600cb320`, `0x600d00a0..0x600d0800`, `0x600d0800..0x600d7800`) remain strictly forbidden per `crash_log.md` §3 and `space_sources.md` §1.3.
- **Proven loaded room found directly inside `BCHK_MAIN`'s own Sec 0 code:**
  - `0x600613f2..0x600613fa` (**8 B**): 2-instruction wrapper `call 0x600608f3,[],0; ret [],4`. Full-image abs32 + relative branch/call scan confirms **sole caller `0x60061026`** (`call 0x600613f2,[],4`, 5 B; next insn `0x6006102b: mov a2,d0`, so `d0`/`MDR` are dead; the two raw `0xcc` byte hits `0x6006130f` and `0x6006376d` were verified mid-instruction inside `0x6006130e: call 0x6005fbda` and `0x6006376c: mov 0x600bdc86,d0`). Bypassing `0x60061026` to `call 0x600608f3,[],0` (5 B, d16, identical behavior) frees `0x600613f2..0x600613fa` (8 B), contiguous with `0x600613fa..0x6006140d` (19 B, sole caller `0x60061430`) -> **27 contiguous proven loaded bytes (`0x600613f2..0x6006140d`)**.
  - Together with `0x60061426..0x60061445` (**31 B**, freeing 8 B wrapper `0x6006143d` via sole caller `0x60061194`), we have **58 proven loaded bytes** in `BCHK_MAIN`:
    1. `0x60061119` & `0x6006112a` (the only 2 callers of `0x60061426`, 5 B each): `call 0x60061426,[],4` -> `call 0x60061426,[],8` (pre-allocates `(4,sp)` local slot; `BCHK_MAIN` at `0x60038b10` has a `0x500` = 1,280 B stack, and peak stack during `{1,0}` is 4 B less than stock).
    2. `0x600613f2..0x6006140d` (**27 B exact**): closed-gate tick body: `movbu (0xa2715d1e),d0; cmp 1,d0; bne 2f; mov sp,a0; inc4 a0; movhu d0,(a0); call 0x60061324,[d2,a2],12; call 0x600607fd,[d2,d3],12; 2: ret [],8`. Sends `{1,0}` via `0x60061324` and calls `0x600607fd` when `0xa2715d1e == 1`, matching stock `0x60061426` + `0x600613fa` identically.
    3. `0x60061426..0x60061434` (**14 B exact**): tick READY-bit-8 gate: `btst 1,(0xa272e471); beq 0x600613f2; jmp usbco_tick` (`usbco_tick` returns `ret [],8`).
    4. `0x60061434..0x60061445` (**17 B exact**): msg 6/7 READY-bit-8 gate (called from `0x600611a0: call 0x60061434,[],0`): `btst 1,(0xa272e471); beq 1f; jmp usbco_msg7; 1: jmp 0x60061369`.
- **Result:** **Proven.** Exact fit (`27/27 B` and `14 + 17 = 31/31 B`) inside proven loaded Sec 0 `BCHK_MAIN` bytes; closed gate now equals stock (`{1,0}` + `0x600607fd`).

### Round 1 fixes: second review and full regression (2026-12-27)
Second static read of `usbco.s`, `usbchg.s`, `patch.py` and the final hook bytes at `96778f1`: R1-R6 done as agreed, no faults found (`analysis/guess`).
Checked by disassembly: each replaced Sec 0 routine has the one or two callers that are patched; frames balance; the closed gate sends `{1,0}` and runs
`0x600607fd` like stock. State 2 never reads `0xa2715d15` itself but is passed through inside one call (proof (a) table), so a stop there also ends in state 1.

All `emulator-only`, on an edit set with everything on (`--usb-live --usb-charge-on --usb-charge-log --trace`, 865 edits, 58 modules; no image built):
- Full regression `test_em10iv_emu.mjs --jobs` with `E140_{ST,BTN,MS2,BL,MYSET_MENU}_EDITS` on that set: PASS, all groups.
- `verify_section_gate_emu.mjs` on that set: PASS. Charge-on, live, charge log, trace and combined verifiers (own builds): PASS.
- Release audit, frozen layout, image store audit, section gate and repo guard: PASS.
- All four options off: `0x100` SHA-256 `62f3bca31af9eff26d555fbc4b0d7fc195173eae35869211f1fc39f4da5ca4f2`, the recorded `v0.5.2-test16` value: PASS.

Not `camera-tested`. Open: does the camera report source 4 for a computer too (cable test with `v0.0.0-autotest1`)? Part B relies on 4 meaning wall adapter.

### First camera test of parts A and B (2026-12-28, `v0.0.0-autotest2`, `camera-tested`)
Live view stays, charging runs at stock 800 mA / 8344 mV and the battery gains charge with live view on; Playback, unplug and movie stops work. Numbers, limits of the test and
what is still open: `combined_test2_camera.md`, "Result".
