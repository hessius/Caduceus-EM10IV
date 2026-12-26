# USB charging, phase 1: a build that only logs (`--usb-charge-log`)

Work order: `usb_charging_work_order.md`. Background: `usb_charging_findings.md`.
Everything in this file is `analysis/guess` (static reading with `fw.py`) unless a line says `emulator-only`.
Nothing here is `camera-tested`. om-emu has no charger chip, so it can never prove charging.

## 1. The charger I2C routine `0x60060b88` (step 1)

Re-checked with `fw.py func 0x60060b88` (488 B, `0x60060b88..0x60060d70`).

| Item | Finding |
|---|---|
| Entry | `call 0x60060b88,[d2,d3,a2],28` (all 38 stock sites use exactly this frame) |
| Arguments | `d0` = type (1 = write, 2 = read), `d1` = register (u8), `a0` = data. Writes pass the 16-bit value; reads pass `19` (0x13, the chip's I2C read address; 0x12 is written to `0xa2715ce8` as the write address). Stock reads: reg `0x3A` (`0x6005ff55`), `0x85` (`0x6005ffd7`), `0x15` (`0x60060080`), all `d0=2, a0=19`. |
| Return | `d0` (u16): read = `(0xa2715ced << 8) | 0xa2715cec`; these two bytes are pre-set to `0xff` (memset at `0x60060bdd`), so a read that never completes returns `0xffff`. Write returns 0. |
| Errors | `0x60060d70(d0=result, d1=code 0x1d00300x, a0=reg)` only calls `dbg_put` when the result is non-zero. No retry, no reset, no state change. |
| Blocking | Opens resource 6 (`0x6006f58e(6, cb 0x60060dea)`), starts the transfer under `bus_lock(3)` / `bus_unlock`, then waits on event flag `(0x60040c8a)` with timeout **3000** (`0x60051143`, twai_flg-shaped: d0 id, d1 pattern 1, a1 mode 1, (4,sp) tmout). A silent chip therefore blocks the caller for one timeout per call. Write = two waits (write + read-back phase), read = one wait. Closes resource 6 (`0x6006f6ed`). |
| Shared state | `0xa2715cd5` (type), `0xa2715ce8..0xa2715ced` (addr, reg, data, result) and the event flag. Not protected by any lock of its own: two concurrent callers would corrupt each other. |

### Who calls it (reverse call graph, `tmp/usbchg/cg.py` = loop over `fw.py xref`)

All 38 direct call sites lie in `0x6005fc78..0x600609a8`. Closing over their callers gives only these entry points:

1. **State-machine handler tables** `0x600bb908..0x600bcec4` (abs32 literals only), walked by `0x600607fd` / `0x600606ef` /
   `0x60060797` / `0x60060770` / `0x60060714`. `0x600607fd` is called only from `0x60061435`.
2. **BCHK message 10** (`0x600611a8` → `0x60060896` → `0x600600f0`).
3. **Init** `0x60061398` (→ `0x60060829`, four writes: Control0 `0x39`=0x1000, Control1 `0x3C`=0x3A3, `0x4E`=0x1000, `0x15`=8344),
   called once from the boot path at `0x60060f9c`. It first sends **message 7** to the BCHK queue with `sync_rpc` (waits for the reply),
   which clears `0xa2715d1e` (see below), then does its I2C writes from its own task.
4. Debug shell `0x613c423a` (strings `"dbg flag : "`, `"state"`, called from the debug command table at `0x613c3800`). Not reached in
   normal use.

None of the semaphore-protected command handlers (`0x60061324` → table `0x600bd2a8`: `0x6005f592`, `0x600614c8`, `0x6005f5af`) and
none of the permission/start path (`0x60060a0c`, `0x60060aa5`) reach `0x60060b88`.

### The task: `BCHK_MAIN` (`0x600610cb`, ep7-lead name; loop confirmed on E140)

```
loop: r = queue_recv(queue (0x60040cc2), buf, 1000)
      if r == -2 (timeout): [0xa2715d1d == 0: debug marks 54/55 around] call 0x60061426      ; the tick
      else dispatch msg 3/4/5 -> 0x60061324 (cmd), 8 -> enable, 6 -> 0xa2715d1e = 1, 7 -> 0xa2715d1e = 0, 10 -> 0x600600f0
0x60061426: if (u8 0xa2715d1e == 1) { call 0x600613fa (cmd {1,0} under sem 0x600409d0); call 0x600607fd (state machine) }
```

### Verdict for step 1: reads can be made safe

A read placed **inside `0x60061426`, on the `0xa2715d1e == 1` path, right after the stock state machine** runs in the same task as
every normal-use caller of `0x60060b88`'s shared state:

- the state-machine handlers and message 10 run in `BCHK_MAIN` itself, so they are serialised with our reads;
- the boot-time init (entry 3) first makes `BCHK_MAIN` process message 7 synchronously (clears `0xa2715d1e`), so from then on the
  tick path, and our reads with it, are skipped until something sets it to 1 again;
- the debug shell is not reachable in normal use.

`0xa2715d1e` is also written directly from app code (`0x602ace0f` 0, `0x602ada55` 1, `0x602adce9` 1, `0x602bdb14` 0, `0x602bdda8` 1,
and `0x600612dc`/`0x6006140d` 1); none of those code paths reaches `0x60060b88`, so a change racing with our tick cannot start a
second I2C transfer. Our reads are therefore exactly as excluded as the stock state machine's own I2C traffic.

Bound on blocking: if a read returns `0xffff` the logger skips the remaining registers of that sample, so a silent chip costs at most
one 3000-unit timeout per sample (one sample per 10 ticks).

Register side effects: on the ISL923x family registers `0x14 0x15 0x39..0x3F 0x4D 0x4E` are plain read/write or read-only status
words with no read-to-clear behaviour (datasheet, `analysis/guess`: chip not identified on the board). Stock itself reads `0x15` and
`0x3A`. All eleven registers are read with the stock read form (`d0=2, a0=19`).

## 2. Answers from the code (step 2)

- **Does the state machine tick while the camera is on?** It ticks whenever `BCHK_MAIN` gets no message for 1000 time units **and**
  `0xa2715d1e == 1`. `0xa2715d1e` is cleared by message 7 (boot init `0x60061398`, `pwr standby enter` path at file `0x6143cb37`,
  app `0x602d905b`) and by direct app writes, and set by message 6 (`pwr standby return`, file `0x6143cc85`), message 8 and direct app
  writes. Nothing ties it to "camera off" alone, so static reading cannot say what its value is in each camera-on state. The log
  records it in every sample (`en=`), which answers this on the camera.
  (The `pwr standby` code at file `0x6143cxxx` runs from internal RAM: its `call` targets are off by `0x1a43c200`, i.e. it executes
  at `0x47000xxx`.)
- **How long is a tick?** The `queue_recv` timeout is 1000; with the usual ITRON millisecond time unit a tick is about 1 s, and longer
  when messages arrive (each message restarts the wait). The log stores the tick count and the stock time is not read, so the
  camera log will show real spacing only through sample count vs. wall-clock test duration.
- **What does boot leave in the charger?** State-1/2 handler `0x6005fcfa` (table `0x600bb914`): `0x3E`=0 (min sys V), `0x14`=0 (charge
  current 0), `0x3F`=448, `0x3B`=448 (input limits), `0x15`=8344 (max sys V). Charger-off routine `0x600600f0` (message 10 and
  `0x600600e3`): `0x3E`=0, `0x14`=0, `0x15`=0. Init `0x60060829` additionally writes Control0 `0x39`=0x1000 (bit 7 = 0, i.e. SMBus
  timeout **enabled** if the chip is ISL923x), Control1 `0x3C`=0x3A3, `0x4E`=0x1000.
- **What is source type 4?** `0x60060aa5`: if `0x60116927(0x400)` is non-zero (the "no USB cable" key state, as
  `feature_screenshot`/`feature_selftest` use it) the type is 0. Otherwise `0x60023639` runs a USB PHY line-state detection
  (writes `0x98f20004`/`0x98f20040`, calls `0x60023710`) and `0x60060ada` maps its result: 0 or 2 → type 2, 1 → type 3, **3 → type 4**,
  else 0. Result 3 is most likely the BC1.2 "dedicated charging port" (D+/D− shorted: a wall adapter), so type 4 = wall adapter,
  types 2/3 = computer ports (`analysis/guess`; the camera test sheet checks this).
