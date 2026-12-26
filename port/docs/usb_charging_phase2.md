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
| Power-off with cable in | `executePowerOffSubAppStateMisc` (`0x60cef2eb`, at `0x60cef4c6` and `0x60cef56e`) | Calls **`0x60cc9e20(1)`** (note argument `1`, unlike UI/boot/PcState callers which pass `0`!). If `1`, calls `0x60cd5ffb` (`shutDownBeforeChargeStart`) and enters `SubAppStateCharge` (`8205`). |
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

