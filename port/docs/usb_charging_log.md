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
3. **Power-off** `0x60061398` (→ `0x60060829`, four writes: Control0 `0x39`=0x1000, Control1 `0x3C`=0x3A3, `0x4E`=0x1000, `0x15`=8344),
   called only from the power-off routine `0x60060f2f` at `0x60060f9c` (see 2.1; this file first called it boot init, which was wrong). It first sends **message 7** to the BCHK queue with `sync_rpc` (waits for the reply),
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
- the power-off code (entry 3) first makes `BCHK_MAIN` process message 7 synchronously (clears `0xa2715d1e`), so from then on the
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

- **Does the state machine tick while the camera is on?** By static reading, normally yes: see 2.1. The log records the enable byte in
  every sample (`en=`), which settles it on the camera.
- **How long is a tick?** The `queue_recv` timeout is 1000; with the usual ITRON millisecond time unit a tick is about 1 s, and longer
  when messages arrive (each message restarts the wait). The log stores the tick count and the stock time is not read, so the
  camera log will show real spacing only through sample count vs. wall-clock test duration.
- **What does boot leave in the charger?** State-1/2 handler `0x6005fcfa` (table `0x600bb914`): `0x3E`=0 (min sys V), `0x14`=0 (charge
  current 0), `0x3F`=448, `0x3B`=448 (input limits), `0x15`=8344 (max sys V). Charger-off routine `0x600600f0` (message 10 and
  `0x600600e3`): `0x3E`=0, `0x14`=0, `0x15`=0. `0x60060829` (power-off, not boot) writes Control0 `0x39`=0x1000 (bit 7 = 0, i.e. SMBus
  timeout **enabled** if the chip is ISL923x), Control1 `0x3C`=0x3A3, `0x4E`=0x1000.
- **What is source type 4?** `0x60060aa5`: if `0x60116927(0x400)` is non-zero (the "no USB cable" key state, as
  `feature_screenshot`/`feature_selftest` use it) the type is 0. Otherwise `0x60023639` runs a USB PHY line-state detection
  (writes `0x98f20004`/`0x98f20040`, calls `0x60023710`) and `0x60060ada` maps its result: 0 or 2 → type 2, 1 → type 3, **3 → type 4**,
  else 0. Result 3 is most likely the BC1.2 "dedicated charging port" (D+/D− shorted: a wall adapter), so type 4 = wall adapter,
  types 2/3 = computer ports (`analysis/guess`; the camera test sheet checks this).

### 2.1 The enable byte `0xa2715d1e` (follow-up, 2026-12-26)

All `analysis/guess` (static reading) unless marked. The only instruction found that writes it is the setter `0x60061369`; these are all its call sites.

| Site | Value | Context |
|---|---|---|
| `0x6006141e` in `0x6006140d` | 1 | Reached from `0x600612dc`, called at `0x601914ee` in boot task `Usr3` (`0x60191144`), after it has waited for sections 3 and 4 and started its tasks. Also BCHK message 8 |
| `0x600611a0` | 1 / 0 | BCHK messages 6 / 7. Message 7 senders: power-off `0x60061398`, firmware update (`0x602d905b`, `api_firmup.c`), standby enter (file `0x6143cb37`). Message 6: standby return (file `0x6143cc85`) |
| `0x602ace0f` | 0 | Still-capture sequence `0x602ac9b3` (entry in the capture table, literal at `0x60439c28`) |
| `0x602ada55`, `0x602adce9` | 1 | Handlers `0x602ada1e` and `0x602adcce`, registered by that same function (`0x602aca1e`, `0x602aca78`, `0x602acaa7`) |
| `0x602bdb14` | 0 | Half-press focus `RdyFcsRdy1` `0x602bda21` |
| `0x602bdda8` | 1 | Handler `0x602bdd8f`, registered by that same function (`0x602bda40`) |

- **Normal value with the camera on: 1.** Boot sets it, and the capture code pauses it and has its own handlers to set it again. Exactly when
  those handlers fire was not traced, so a missed resume can't be excluded. Expect gaps in the log around half-press and exposure.
- **`0x60061398` is power-off, not boot.** Its only caller is `0x60060f9c` in `0x60060f2f`, whose callers include the
  "Power OFF" / "Power Reboot" function `0x601e6f4a`. The register values it writes are what power-off leaves in the chip.
- **Why it reads 0 in om-emu: a harness limit.** `Usr3` waits for sections 3 and 4 before it reaches `0x601914ee`, but in om-emu READY
  (`0xa272e470`) stays `0x00000001`, so those waits never finish (READY value `emulator-only`, the conclusion is inferred). When the byte is
  set to 1 there, the stock tick stops at `0x6005fc6d`, a divide by a battery reading om-emu doesn't model (`emulator-only`).
- **During stock charging it must be 1**, if stock charging is run by `0x600607fd` as the findings say: its only call is behind this check.

### 2.2 Would the logger run and write while charging with the camera off?

- **Runs: likely, when the camera is switched off with USB connected.** `executePowerOffSubAppStateMisc` (`0x60cef2eb`) then calls
  `shutDownBeforeChargeStart` through `0x60cd5ffb` instead of the normal shutdown and enters the charging state. No CPU reset was found on
  that path, so the sections, READY and our RAM buffer should survive. Connecting USB to a camera that is already off is a separate wake-up that was not traced.
- **Writes: don't count on it.** The same code calls `changeMediaAutoMount(0)`. If the card is unmounted, `MEDIA_STATUS` is not `0xf000` and
  samples stay in RAM (60 samples, 10 min). If it isn't, the write is attempted and may fail.
- **Switch on before unplugging.** Leaving the charging state calls `stopCharging`, `changeMediaAutoMount(1)` and
  `startBootAfterChargeStop` (`0x60cd60a6`); `0x60cf0aef` does this when the power lever is on. The buffer should then be written, unless that
  restart clears RAM (not proven). Unplugging with the lever off may power the camera down and lose the samples.

## 3. Implementation (`--usb-charge-log`, step 3 + additions a & b)

Patch folder: `port/patches/feature_usb_charge_log/` (`patch.py`, `usbchg.s`). Opt-in build flag `--usb-charge-log`, **off by default**
in every release; requires layout `v2` and `feature_sec1_ext`. Strictly read-only on charger hardware: `0x60060b88` is called only with
`d0=2` (read), `a0=19`, and only when `0xa2715d1e == 1`; `0xa2715d00` is never written and no start/stop charging function is called.

### 3.1 Camera fact (addition a) & independence from live view

- `camera-tested` (Jesper): when switched on and connected to a computer, the E-M10 IV shows a menu **"Spara, MTP, Sluta"**.
  Choosing **Sluta** shows only **"USB-Kabel Bort"** (remove the USB cable), with no live view or shooting. Spara, MTP and a wall
  adapter are untested.
- Because our hook runs inside `BCHK_MAIN` (`0x600610cb`), not in live view or `appevent`, it keeps sampling during the USB menu,
  on "USB-Kabel Bort", during Spara/MTP (buffered in RAM), and on a wall adapter.

### 3.2 Hook site, section & space used, and load-order argument (Hard Rule 5)

All three stock edits live in **Section 0** (resident from reset, `< 0x600D7800`, registered in `port/config/e140.json` under
`usb_charge_log_sites` with `"only_with": "feature_usb_charge_log"`):

| Address | Size | Stock | Patched (`analysis/guess`, verified with `fw.py dis`) |
|---|---:|---|---|
| `0x60061194` | 5 B | `call 0x6006143d,[],4` | `call 0x6006140d,[],8` (sole caller of the 8 B wrapper `0x6006143d`, 0 abs32 refs; frees `0x6006143d..0x60061445`) |
| `0x600613fa` | 19 B | single-caller helper `{1,0}` (sole caller `0x60061430`, 0 abs32 refs) | **In-place Section 0 gate (`sec0_gate`)**: `btst 1,(0xa272e471); beq 1f; jmp usbchg_tick; 1: ret [],8; nop; nop` |
| `0x60061426` | 31 B | `0x60061426..0x60061445` (tick + dead wrapper `0x6006143d`) | `add -4,sp`; stock `en==1` check; cmd `{1,0}` inlined at `(4,sp)` (not `(0,sp)`: MN10300 `call` writes return PC to `(0,sp)`) -> `call 0x60061324,[d2,a2],12`; `call 0x600607fd,[d2,d3],12`; `bra 0x600613fa` |

`0x6006140d` stays untouched at its stock address.

- **Load-order argument (Hard Rule 5, `analysis/guess`):** `BCHK_MAIN` is started at `0x60044c52`, *before* `Usr1` (`0x60045202`)
  copies Section 1. Therefore the hook must never jump into any loaded section ungated. Our gate at `0x600613fa` sits in Section 0
  (resident from reset) and tests **READY bit 8** (`btst 1,(0xa272e471)`, set by `wait_section_loaded` only after all 9 sections 1..9
  are copied and constructed). While bit 8 is clear, `sec0_gate` returns immediately (`ret [],8`) with zero references outside Section 0.
  Once bit 8 is set, Section 1 ext (`usbchg_tick`), Section 4 (`fopen`/`fwrite`/`fclose`/`fseek`/`ftell`), Section 5
  (`MEDIA_STATUS`/DevLink) and Section 6 (`CA_STATE`) are all present and constructed.
- **Space used:** **55 B** in-place in Section 0 + **1,288 B** read-only code/strings in the **Section 1 extension** (`reloc1`,
  `0x60211000..0x60220800`; placed at `0x60215150` on the `v0.5.2-test16` stack, `0x60213f30` on `v0.5.2` defaults). 0 B in
  inter-section gaps; 0 image stores; 0 `clr aN`.
- **RAM workspace:** 4-byte heap pointer `USBCHG_STP` at `0xa2682ce8` (main `.bss` alignment slack below lens context buffer
  `0xa2682d00`, right after `feature_trace`'s `0xa2682ce0..0xa2682ce5`, cleared to 0 by `hw_fill_zero` at boot; 0 stock u32 literals across any alias `0x?2682ce8..0x?2682ceb` (`analysis/guess`); verified 0 at boot and write-probed
  untouched in `om-emu`, `emulator-only`). On the first tick after READY, `malloc(4096)` (Class 2) allocates a single persistent block:
  64 B header (`magic='UCHG'`) + 60 × 56 B = 3,360 B bounded ring buffer (10 min at 10 s/sample; oldest dropped if full) + 512 B line
  scratch buffer. Peak `BCHK_MAIN` stack usage stays well inside its `0x500` (1,280 B) stack because `fopen`/`fwrite`/`fclose`/`fseek`/`ftell`
  proxy via `sync_rpc` (`0x60054b33`, 72 B frame) to the file server queue `0x60040cf2` (`analysis/guess`).

### 3.3 Card-mount safety during Spara / MTP (addition b)

Before every `fopen`, `uc_dev_state` performs lock-free reads of two stock subsystems (`analysis/guess` from E140 disassembly, not yet
`camera-tested`; bitmask logic verified in `om-emu` by poking the fields, `emulator-only`):

1. **`MEDIA_STATUS` (`*(u32*)0x61fa9020`)**: written by `mount_set` (`0x6077d277`); `0xf000` = SD mounted `OK`. Bit 0 of `db` is set
   whenever `MEDIA_STATUS != 0xf000`.
2. **DevLink singleton (`*(u32*)0x61fa90a8` -> `0x622ca890`, sub-object `+16` = `0x622ca8a0`)**: instantiated by `0x60783377`
   (constructor `0x607833dc`) from `startCheckUsbSelectSeting` (`0x60cd62e0` -> `disconnect` `0x60ccca2c`) and `startPc` (`0x60cd6441`
   -> `connect` `0x6078387c`). When `0x61fa90a8 != 0`, `uc_dev_state` checks all 7 activity fields:
   - `db` bit 1: `*(u16*)0x622ca8ba` (`+26` active protocol) `!= 0xffff` (`0`=Storage/Spara, `4`=MTP, `5`=PC Link, `1`=Print, `6`=PCM; set at `0x607847ec`, cleared to `0xffff` at `0x607845ab`)
   - `db` bit 2: `*(u16*)0x622ca8cc` (`+44` transition state) `!= 0` (set to `1` immediately on `connect` at `0x607839fe`)
   - `db` bit 3: `*(u32*)0x622ca8c0` (`+32` `isConnected`, getter `0x607835af`) `!= 0`
   - `db` bit 4: `*(u32*)0x622ca8c4` (`+36` SD unmounted for USB, cleared only after `"USB: Remount"` in `0x607846fe`) `!= 0`
   - `db` bit 5: `*(u16*)0x622ca8d4` (`+52` connect FSM step) `!= 0`
   - `db` bit 6: `*(u32*)0x622ca8dc` (`+60` `Mount_USB_Strage` handle, set at `0x60784996`) `!= 0`
   - `db` bit 7: `*(u32*)0x622ca8f4` (`+84` USB driver active flag, set at `0x60784841`) `!= 0`

**Evidence & scope:**
- On the **"Spara, MTP, Sluta"** menu (`startCheckUsbSelectSeting` calls `disconnect`) and on **"USB-Kabel Bort"** (`startWaitUsbDisconnect`
  `0x60cd6565` never calls `connect`), all 7 DevLink fields are idle and `MEDIA_STATUS == 0xf000`, so `db == 0` and logging writes normally.
- On **Spara** (`proto=0`) or **MTP** (`proto=4`), `connect` (`0x6078387c`) sets `trans=1`, `proto`, `isConnected`, and unmounts SD
  (for every protocol except Print=1, `0x6078395e`). Even if MTP kept `MEDIA_STATUS == 0xf000`, `db` is still non-zero from `proto/isConnected`.
  While `db != 0`, **zero SD I/O occurs**; samples stay in the 60-slot RAM ring buffer and are flushed (up to 8 lines/tick) only after USB
  disconnects and `"USB: Remount"` returns `db == 0`.
- **Caveat:** this detection rests purely on static E140 disassembly (`analysis/guess`) + mocked-RAM `om-emu` testing (`emulator-only`).
  If real hardware takes an unexpected path into USB Storage/MTP without going through `0x6078387c`, `MEDIA_STATUS != 0xf000` still
  catches Mass Storage unmount, and testing starts with the wall adapter first and a non-precious/backed-up SD card.

### 3.4 Log file format & stock addresses read

File: `C:\EM10MOD\USBCHG.TXT` (opened `"ab"`, size checked via `fseek(fp, 0, 1)` + `ftell(fp)` — note E140 `filewrap.c` `0x60645ebc`
uses `1 = SEEK_END`, `2 = SEEK_SET`, `0 = SEEK_CUR`! Hard-capped at **65,536 B**; silent no-op if card or `EM10MOD/` is missing).
Rate-limited via `get_tim` (`0x600317f0`) to at most one sample every **10,000 ms** (10-tick fallback if timer does not advance).

Header: `# usbchg v1 ms ticks ca usb bat tmp perm en chg src st sub dp db if r14 r15 r39 r3a r3b r3c r3d r3e r3f r4d r4e`

| Column | Source | Type / Meaning |
|---|---|---|
| `ms`, `ticks` | `get_tim` `0x600317f0`, `ST.ticks` | u32 OS ms, u32 `BCHK_MAIN` tick count |
| `ca`, `usb` | `0x61bfe2cc` (u16), `0x60116927(0x400)` | CA UI state; USB key (`1`=no cable, `0`=cable) |
| `bat`, `tmp` | `0xa2715cc2` (u16), `0xa2715d06` (u8) | Battery level value, temperature value |
| `perm`, `en` | `0xa2715d00` (u8), `0xa2715d1e` (u8) | Charge permission (read-only), SM enable |
| `chg`, `src`, `st`, `sub` | `0xa2715d02/04/cfc/cfe` (u16 each) | Charge state, source type, SM state, SM substate |
| `dp`, `db`, `if` | DevLink `+26`, `uc_dev_state`, I2C status | DevLink proto (`ffff`=none, `0000`=Spara, `0004`=MTP); busy mask; I2C flag (`0`=skipped `en!=1`, `1`=all 11 ok, `2`=stopped on `ffff`) |
| `r14..r4e` | `0x60060b88(2, reg, 19)` | 11 u16 charger registers (`0x14 0x15 0x39..0x3F 0x4D 0x4E`); `ffff` if skipped/aborted |

## 4. Verification results (step 4, all `emulator-only`)

- **Byte-identical OFF build:** rebuilt `port/releases/v0.5.2-test16/edits.json` from source with `--usb-charge-log` off — `edits` list
  identical and patched `0x100` SHA-256 identical (`62f3bca31af9eff26d555fbc4b0d7fc195173eae35869211f1fc39f4da5ca4f2`). With
  `--usb-charge-log` on: 852 edits / 852 spans pass all audits (`0x100` SHA-256 `4850be12059b5f118722992db84e3db5f243c396ce25bb33ef0df65025de7a66`).
- **Release & gate audits:** `python3 port/scripts/check_release_audit.py` PASS (all cases including `v2 v0.5.2 defaults + usb_charge_log`,
  648 edits, plus negative test refusing `usb_charge_log` sites without the module); `test_section_gate.py`, `check_repo_guard.py`,
  `check_frozen_layout.py`, `test_fw_atlas.py` (14/14), `test_image_store_audit.py` all PASS.
- **Dedicated `om-emu` verifier (`node port/scripts/emu_harness/verify_usb_charge_log_emu.mjs`, `emulator-only`):**
  1. **RAM write-probe:** `0xa2682ce8` (and cached `0x62682ce8`) starts 0 at boot and untouched on stock across LV/menu/S1/S2/play.
  2. **Live `BCHK_MAIN` + silent chip + USB safety:** Section 0 gate stays closed before READY bit 8 (`STP == 0`); after READY,
     `BCHK_MAIN` ticks naturally (`enBoot=0` in `om-emu`), rate-limits to `>= 10 s`, runs the full `0x60061426 -> 0x60061324 -> 0x600607fd -> usbchg_tick -> 0x60060b88(2, 0x14, 19)` path when `en=1` (with `0x6005fc14` stubbed in emu RAM only to bypass stock's divide-by-zero on unemulated S-CPU ADC ch 6), returns cleanly on silent-chip `0xffff` timeout (`if=2`, `r14=ffff`, `0xa2715d00` unchanged), skips I2C when `en=0` (`if=0`), blocks writes and buffers samples in RAM during simulated Storage (`dp=0000`, `MEDIA_STATUS=0`) and MTP (`dp=0004`, `MEDIA_STATUS=0xf000`), and flushes both buffered lines after disconnect/remount.
  3. **Missing `EM10MOD/`:** silent stock behaviour, `open_fail >= 1`, no file created, no crash.
  4. **File size cap:** pre-seeded 65,536 B file sets `capped=1`, zero bytes appended.
- **Full emulator regression (`node port/scripts/test_em10iv_emu.mjs`):** `ALL PHASE 3 TESTS PASSED (emulator-only)` (exit code 0; double `--package-all` hash determinism + binary audit + all emulator stages).

## 5. Camera test sheet (phase 1, 9 steps)

Pre-flight: use a backed-up/spare SD card with an existing `EM10MOD/` folder and a stock battery below ~80% charge; delete any old
`EM10MOD/USBCHG.TXT`. Keep the camera attended. (Phase 1 is **read-only** on the charger: it does not enable charging.)

1. **Baseline, charging while off:** With the camera on, plug in the wall adapter, then switch the camera **off**. Check that the charging
   lamp is on and wait ~60 s. Switch the camera **on before unplugging**, wait ~30 s, then unplug. Note the lamp and what the screen shows.
   (No rows from the 60 s means the samples were lost at the restart, see 2.2.)
2. **On, no USB:** Switch the camera on in P mode (no cable). Wait ~30 s in live view (confirm normal operation; take one test shot if desired).
3. **On, wall adapter:** While still on, plug in the USB wall adapter. Note what the screen shows (live view or a USB menu?) and wait ~30 s.
4. **Unplug wall adapter:** Unplug the wall adapter while still on; wait ~15 s.
5. **On, computer — USB menu:** Plug into a computer so the **"Spara, MTP, Sluta"** menu appears. Do not select anything; wait ~30 s.
6. **Computer — Sluta:** Select **Sluta** (shows **"USB-Kabel Bort"**), wait ~30 s, then unplug the USB cable and wait ~15 s.
7. **Computer — Spara:** Replug into the computer, select **Spara** (mass storage), wait ~30 s, safely eject the camera on the computer, unplug the cable, and wait ~15 s (lets the RAM buffer flush to `USBCHG.TXT`).
8. **Computer — MTP:** Replug into the computer, select **MTP**, wait ~30 s, unplug the cable, and wait ~15 s (lets the RAM buffer flush).
9. **Read log & verify card:** Switch the camera off, put the SD card in a reader, run a filesystem check, and save `EM10MOD/USBCHG.TXT` (confirming `en`, `src`, `ca`, `dp`, `db`, `if`, and all 11 charger registers `0x14..0x4E` — especially Control0 `0x39` bit 7 for SMBus timeout).
