# E140 v1.1 Crash Record (`EM10MOD/CRASH.BIN`) — Reverse Engineering & Port Spec

Research reference for porting `caduceus-ep7`'s crash record dump (`CRASH.BIN`, issue #142) to the Olympus OM-D E-M10 Mark IV (`E140`, firmware v1.1, MN10300/AM33-2).

**Evidence labels (`AGENTS.md` Rule 9):** Static addresses, byte sequences, and call graphs below are **`analysis/guess`** (verified by disassembly and full-image scans on stock E140 `0x100`, SHA-256 `5f2bfb36…ade1fa5`). Runtime execution of the in-place gate `hk` (was `cl_gate`), `cl_nmi`, `cl_first`, the `R = 0xa2ae8100..0xa2aea5b4` RAM write-probe, SD card `EM10MOD/CRASH.BIN` flush, and `e140_crash.py` decoding are **`emulator-only`** (`om-emu`, `port/scripts/emu_harness/verify_crash_log_emu.mjs`). **Nothing here is `camera-tested` yet** (including whether DRAM retains `0xa2ae8100` across a physical WDT reset).

---

## 1. Executive Summary of E140 vs E-P7 Differences

Never copy raw E-P7 addresses (`AGENTS.md` Rule 6). Independent E140 verification found **seven material differences** from E-P7:

| Item | E-P7 (`E142`) | E140 v1.1 (verified, `analysis/guess`) | Impact |
|---|---|---|---|
| C1 displaced string imm (`HOOK_IMM`) | `0x600774ec` | **`0x600774fc`** (`"[SYS WANA] NMI_INT Hassei!\n"`) | Only a stock string pointer for the two debug prints, which the in-place gate now replaces (no replay needed) |
| CPU1 current-TCB pointer | `0x626616c4` | **`0x62661684`** | CPU0 (`0x621a630c`) and CPU2 (`0x6267c09c`) match; CPU1 shifted `-0x40` |
| `COPIED` section bitmask | `0xa272e420` | **`0xa272e474`** | the in-place gate `hk` tests `btst 1,(0xa272e474)` (Sec 1) or `btst 0x20,(0xa272e474)` (Sec 6) |
| Capture history ring (`RING`) + ring count | `0xa26a0aa0` (3 rings assumed) | **`0xa26a089c`**, **2 rings only** (CPU0 = idx 0, CPU2 = idx 1 via `0x603f2183`) | `RING + 2*0x448` (`0xa26a112c`) is NOT a ring on E140 (it is the 2-byte busy lock + temp buffer). Copy `RING + 0x448` (`0xa26a0ce4`) for CPU2, zeros for CPU1! |
| REC abort / REC working block | `0xa26a0a94` / `0xa26a1ca8` | **`0xa26a0890`** (`RING - 12`) / **`0xa26a1aa4`** (`RING + 0x1208`) | Same relative displacements (`-12` fits d8, `+0x1208` fits d16) |
| Bus-window mode array (`WMODE`) | `0xa2716034` | **`0xa2715ff0`** (`bus_modeget` `0x600668c1`) | 3 words (`0xa2715ff0`, `0xa2715ff4`, `0xa2715ff8`) |
| `P` block / `O_GRAIN` 128 B slot | `P = pool + h - 1`, 1024 B `'EP7B'`, `P+1000` → `GDIA` | `HLS_TID` `0x622ca680` / `h` `0x622ca682`, **`P = 0xa1b00000 + (h<<7)`** in `[0xa1f8d800, 0xa1f98440)`, 256 B **`'E14P'`**; no `GDIA` | Copy **`P[0..128]`** directly into the 128-B slot (`0x9bc..0xa3c`); `O_GPTR` = `P_LOOKS_PTR` (`(8,P)`) |
| Static CPU0 task table (`ICTLOG`) | `137 = ICTLOG`, `138 = DBG_OUT` … | **No `ICTLOG` task** (`137 = DBG_OUT` … `142 = PWR_STANDBY`); CPU1 includes `38 = DBG_MESSAGE_CPU1` | Use E140 tables (`0x613feff0`, `0x614000b2`, `0x614008aa`) in `e140_crash.py` |

---

## 2. NMI Handler, `wdt_hw_set`, C1 Hook Site, and NMI Vector Stubs

### 2.1 NMI Handler (`0x60059a9d..0x60059cee`, `analysis/guess`)
Full linear decode of `nmi_handler` (`0x60059a9d..0x60059cee`, 593 B, 159 instructions):
- Zero undecodable / `.byte` / `(bad)` instructions.
- Entry:
  ```asm
  60059a9d: movm [d2,d3,a2],(sp)
  60059a9f: add  -4,sp
  60059aa2: mov  1,d0
  60059aa4: call 0x600219ab,[],0          ; wdt_hw_set(1) -> arms ~1 s WDT
  60059aab: mov  0x600774fc,a0            ; <-- C1 HOOK SITE (6 B: fc dc fc 74 07 60)
  60059ab1: call 0x600224ff,[d2,d3,a2,a3],28  ; <-- RESUME (BACK) = dbg_printf
  60059ab8: mov  (0x8050),d2              ; CPU ID
  60059abb: exthu d2
  ```
- **In-place gate (`0x60059aab..0x60059acd`, 34 B; replaces the Sec 0 padding gate of the first version, `analysis/guess` + `emulator-only`):**
  - Stock bytes (34 B): `fcdcfc740760 dd4e8afcfff01c 3250801e aa00 c927 fcdc187507 60dd398afcfff01c` = `mov 0x600774fc,a0; call dbg_printf,[d2,d3,a2,a3],28; mov (0x8050),d2; exthu d2; cmp 0,d2; bne 0x60059ae5; mov 0x60077518,a0; call dbg_printf,[d2,d3,a2,a3],28`.
  - New bytes (22 B live + 12 B unreachable `nop`): `btst 1|0x20,(0xa272e474); beq 0x60059ac5; jmp cl_nmi; nop*12; 0x60059ac5: mov (0x8050),d2; exthu d2; cmp 0,d2; bne 0x60059ae5`. The stock CPU dispatch is moved to `0x60059ac5` so its fall-through lands exactly on `0x60059acd`.
  - Confirmed from the disassembly (the builder re-checks it on every build): the span holds exactly the two prints, their `mov imm,a0` set-up and the CPU dispatch; no branch, call or 32-bit literal (any alias) enters `0x60059aac..0x60059acc`; the code after it (`0x60059acd`, `0x60059ae5`) reads only `d2` (CPU id) and the saved `d2,d3,a2,a3`: `a0`, `d0`, `d3` are reloaded before use on every path, `d1`, `a1` and MDR are never read before being written, and flags are re-created by `cmp`. The prints preserve `d2,d3,a2,a3` and the stack, so removing them changes no live state.
  - **Lost with a closed gate (the only stock behaviour lost): the two debug-console lines (`"[SYS WANA] NMI_INT Hassei!"` and the per-CPU line). They go to the debug port only; the watchdog is already armed, so the reset happens a little sooner.** The open gate loses the same two lines.
  - `cl_nmi` restores `d0,d1,d2,d3,a1,a2,a3,sp` and leaves `a0` as scratch (dead), then `jmp 0x60059ac5`. MDR/LIR/LAR are never touched.
- **ABI, stack, and clobber contract (`wdt_hw_set`):**
  - `wdt_hw_set` (`0x600219ab..0x600219e3`, 56 B) returns to `0x60059aab` with `d0 == 0` and flags from `cmp 0,d0`; neither is needed after the span.
  - `hk` uses 0 stack, no store, no call. `cl_nmi` and `hk` never execute `call`, `ret`, `mul`, `div`, `setlb`.
  - `cl_nmi` uses 28 B below the handler's `sp` (the stock calls that follow later use at least as much).
- **Hardware status registers read by `nmi_handler`:**
  - CPU ID: `mov (0x8050),d2; exthu d2` (`0x60059ab8`: `3250801e`).
  - `NMIINTREG`: `mov (0x8900),d0` (`0x60059c18`: `300089`). Bits verified at `0x60059c4e..0x60059c78`: `0x01` = `EXT_NMI_INT`, `0x02` = `WATCHDOG_TIMEROVER`, `0x04` = `FATAL_SYSTEM_ERROR`.
  - `SYSERRREG`: `mov (0x8044),d0` (`0x60059c28`: `304480`). Bits verified at `0x60059c8d..0x60059ccc`: `0x04` = `MISSA_ERROR`, `0x08` = `UNIMP_ERROR`, `0x20` = `MEM_ERROR`, `0x200` = `UNIMPEX_ERROR`.
- **Per-CPU current-TCB pointers and task ID read:**
  - CPU0 (`0x60059acd`): `a0 = (0x621a630c)`, frame `0x62ae8000`, `movhu (16,a0),d0; exth d0` (s16).
  - CPU1 (`0x60059af6`): `a0 = (0x62661684)`, frame `0x62ae8040`, `movhu (16,a0),d0; exth d0` (s16).
  - CPU2 (`0x60059b1f`): `a0 = (0x6267c09c)`, frame `0x62ae8080`, `movhu (16,a0),d0; exth d0` (s16).
  - All three TCB pointers are independently cross-confirmed in `addec_irq_handler` (`0x600561c1`, `0x6005624a`, `0x600562cc`).

### 2.2 NMI Entry Stubs & Register Frames (`0x62ae8000`, `analysis/guess`)
Three `0x40`-byte cached frames starting at `FRAMES = 0x62ae8000` (total `0xc0` = 192 B):
- **CPU0 stub** `0x60055250..0x600552b2` → frame `0x62ae8000`, ends `calls 0x60059a9d; rti`.
- **CPU1 stub** `0x600552c0..0x60055322` → frame `0x62ae8040`, ends `calls 0x60059a9d; rti`.
- **CPU2 stub** `0x60055330..0x60055392` → frame `0x62ae8080`, ends `calls 0x60059a9d; rti`.

Exact frame layout verified across all three stubs:

| Offset | Field | Written by |
|---:|---|---|
| `+0x00` | Last task ID (`s32`) | `nmi_handler` (after C1 runs; stale until then) |
| `+0x04` | `SP` (`mov sp,a0`) | NMI stub (`0x600552a3` / `5313` / `5383`) |
| `+0x08` | `PSW` (`(sp)`) | NMI stub (`0x60055293` / `5303` / `5373`) |
| `+0x0c` | `PC` (`(4,sp)`) | NMI stub (`0x6005529b` / `530b` / `537b`) |
| `+0x10` | Bus monitor (`(40, 0x99700000)` after clearing `(0, 0x99700000)`) | NMI stub (`0x6005525c..6d`) |
| `+0x20..+0x2c` | `d0`, `d1`, `d2`, `d3` | NMI stub |
| `+0x30..+0x3c` | `a0`, `a1`, `a2`, `a3` | NMI stub |

---

## 3. Resident Section-0 FF Hole for `cl_gate` (SUPERSEDED, not used)

**Superseded (2026-12-15): the gate no longer uses the Sec 0 padding `0x600cb320..0x600cb340`.** The hole is not a section tail (AGENTS.md rule 5) and the owner decided on no exception; the gate sits in place in `nmi_handler` (section 2.1). The notes below stay as boot-load background only. `0x600cb320` is removed from the config, patch and audit lists and the build refuses an edit there (tested).

### 3.1 Stage-0 Boot Load & `.bss` Zero Proof
Disassembly of CPU0 reset entry (`0x60020020..0x6002039c`):
1. The bootloader loads `0x60020020..0x60030000` (64 KiB) and jumps to `0x60020020`.
2. `.bss` clear calls (`hw_fill_zero` `0x6002046d`, which masks `d0`/`d1` with `(& 0x3fffffff) | 0x80000000` and zeroes `[d0, d1)` via DMA):
   - `0x60020059`: clears `0x62038100..0x6203c934` (sensor `.bss`).
   - `0x60020074`: clears **`0x621caf00..0xa2794b88`** (main `.bss`, physical `0x821caf00..0x82794b88`).
   - **`COPIED` (`0xa272e474`) lies strictly inside `[0x621caf00, 0x62794b88)`**, so it is guaranteed zeroed before stage-0 loads resident code, before interrupts/NMI enable, and before `BOOT_CPU0` runs.
3. Stage-0 resident load (`0x600201db..0x600201fd`):
   - `a0 = 0x406b0000` (flash source), `a1 = 0xa0030000` (uncached RAM dest `0x60030000`), `d0 = 0x600d0800 - 0x60030000 = 0xa0800` B → `call flash_read_pages` (`0x6002144e`).
   - **Important:** Resident Section 0 ends at **`0x600d0800`**, NOT `0x600d7800`. The 28,672 B range `0x600d0800..0x600d7800` is an unloaded inter-section gap (all `0xFF`, **FORBIDDEN**).
   - Flash alias offset for resident Section 0: `BASE_FLASH = 0x406a0020 - 0x60020020 = -0x1f980000` (confirmed by `0x60030000 + BASE_FLASH = 0x406b0000` and `desc_table` `0x600269d8` Sec 1 `0x600d7800 ↔ 0x40757800`).
4. `load_section` (`0x600457f5..0x6004587a`) ORs `1 << (id - 1)` into `COPIED` (`0xa272e474`) at `0x60045864..0x60045877` immediately after copying section `id`. Little-endian byte 0 (`0xa272e474`) holds bits 0..7 (Sec 1..8), so:
   - `btst 1,(0xa272e474)` tests **Sec 1 copied** (bit 0).
   - `btst 0x20,(0xa272e474)` tests **Sec 6 copied** (bit 5).

### 3.2 Pure-`0xFF` Holes in Resident Section 0 (`0x60020020..0x600d0800`)
All pure-`0xFF` runs `>= 64 B` loaded by bootloader/stage-0:
- `0x600272f5..0x6002e020` (27,947 B)
- `0x6002e8c4..0x60030000` (5,948 B)
- `0x600467bc..0x60048000` (6,212 B)
- `0x60048010..0x60050000` (32,752 B)
- `0x6005009a..0x60051000` (3,942 B)
- `0x600c204d..0x600c8000` (24,499 B)
- **`0x600c8010..0x600d0000` (32,752 B)** — between 16 zero bytes at `0x600c8000` and CPU2's vector table at `0x600d0000` (identical structure to E-P7's gate hole)
- `0x600d009a..0x600d0800` (1,894 B)

### 3.3 Selected `cl_gate` Slot (`0x600cb320..0x600cb340`)
Full-image xref scan over `0x600c8010..0x600d0000` across all 4 abs32 aliases (`+0`, `+0x40000000`, `BASE_FLASH`, `BASE_FLASH + 0x40000000`) plus all MN10300 d16/d32 relative `call`/`calls`/`jmp` encodings:
- **0** relative call/calls/jmp hits in the entire 32,752 B run `0x600c8010..0x600d0000`.
- **0** abs32 hits across all 4 aliases in `0x600cb300..0x600cb360` (96 B completely clean).
- Recommended slot: **`GATE_AT = 0x600cb320`, `GATE_END = 0x600cb340`** (32 B; `cl_gate` is 27 B) with `GATE_GUARD = 16` (`0x600cb310..0x600cb350` pure `0xFF`, 0 xrefs).
- Backup wide zero-hit window inside the same hole if ever needed: `0x600cd0fa..0x600cd560` (1,126 B, 0 hits).

---

## 4. Capture History Ring, REC Abort Word, and REC Working Block (`analysis/guess`)

- **`rec_history_add` (`0x603f1cff..0x603f1eef`, 496 B):**
  - Calls `rec_ring_idx` (`0x603f2183`), multiplies index by `0x448` (1,096 B), and adds **`RING = 0xa26a089c`** (`0x603f1d0d`: `fb 15 48 04 fc c1 9c 08 6a a2`).
  - Task letter mapping (`0x603f1d26..0x603f1dd8`): matches E-P7 letters (`F`, `I`, `M`, `P`, `S`, `V`, `E`, `v`, `i`, `p`, `m`, `z`, `x`, `B`, else `?`).
  - **CRITICAL — only 2 rings exist on E140:**
    - `rec_ring_idx` (`0x603f2183..0x603f2194`) checks `cpu = (0x8050)`: returns **`0`** for CPU0 (and CPU1), **`1`** for CPU2!
    - The ring initializer (`0x603f1cc2..0x603f1cfc`) loops `d1 = 0..1` (`cmp 2,d1; blt`), clearing 2 × `0x448` B (`0xa26a089c` for CPU0, `0xa26a0ce4` for CPU2), 2 busy-flag bytes at `0xa26a112c` (`= 0xa26a089c + 2*0x448`), and 2 × 1,208 B overflow buffers at `0xa26a1138`.
    - **Consequence for `cl_nmi`:** `O_RING0` always copies `0xa26a089c` (CPU0). For `O_RINGN`, copy **`0xa26a0ce4` (`RING + 0x448`) when `cpu == 2`** (setting `F_RN`), and copy **zeros when `cpu == 0` or `cpu == 1`**! Do **not** read `RING + 2*0x448` (`0xa26a112c`).
- **REC abort word (`ABORT`):** **`0xa26a0890`** (`0x603ec95c`: `fc a4 90 08 6a a2`; set to `1` at `0x603ed561`).
  - Displacement from `RING`: `0xa26a0890 - 0xa26a089c = -12` (fits signed d8 `-128..127`).
- **REC working block pointer (`RECBLK`):** **`0xa26a1aa4`** (`0x603f98bd`: `fc a5 a4 1a 6a a2`; cleared/allocated in `0x603f9820..0x603f9930`).
  - Displacement from `RING`: `0xa26a1aa4 - 0xa26a089c = +0x1208` (`+4616`, fits signed d16 `0..0x7fff`).

---

## 5. Bus-Window Mode Array, ADDEC, System-Down (`XCODE`), and Static Task Tables (`analysis/guess`)

### 5.1 Bus-Window Mode Array (`WMODE`)
- Verified in `bus_modeget` (`0x600668c1..0x600668d1`) and `bus_modeset` (`0x600668d1..0x600669c4`):
  - `0x600668c1`: `30 50 80 fc dc f0 5f 71 a2 1c 54 f3 00` (`mov (0x8050),d0; mov 0xa2715ff0,a0; exthu d0; asl2 d0; mov (d0,a0),d0`).
  - **`WMODE = 0xa2715ff0`** (3 words: CPU0 `+0`, CPU1 `+4`, CPU2 `+8`).

### 5.2 ADDEC Error Registers (`ADDEC`)
- Verified in `addec_irq_handler` (`0x60056138..0x600563xx`):
  - **`ADDEC = 0x9a000000`**, stride **`0x100`** (`CPU0 = 0x9a000000`, `CPU1 = 0x9a000100`, `CPU2 = 0x9a000200`).
  - Offsets: `+8` ADDR, `+12` R DATA, `+16` W DATA, `+20` STATUS.
  - Confirmed instructions: `0x6005616f/82/95/a8` (CPU0), `0x600561f8/20b/21e/231` (CPU1), `0x6005627a/8d/a0/b3` (CPU2).

### 5.3 System-Down Code (`XCODE`)
- **`XCODE = 0x8ff000b0`**:
  - Writer `sys_down_req` (`0x600589d9..0x600589ea`): `mov d0,(0x8ff000b0); mov 1,d0; mov d0,(0x99200400); retf [],0` (called by `nmi_handler` at `0x60059c46` with `d0=1` on CPU1, `d0=4` on CPU2).
  - CPU0 handler `sys_down_irq` (`0x600589f3..0x60058b8d`): reads `(0x8ff000b0)`, decodes identical codes to E-P7 (`1` CPU1 NMI, `2` CPU1 ADDEC, `3` Heap Destroy, `4` CPU2 NMI, `5` CPU2 ADDEC, `0x10` ARM, `0x20` COMMON, `0x30` SCPU, `0x50` WiFi, `0x60` BLE), arms `wdt_hw_set(1)` at `0x60058b84`, and spins at `0x60058b8b`.

### 5.4 Static Task Name Tables (for `e140_crash.py`)
Pointer array in `.data` init image at **`0x6002e064`**: `{0x613feff0, 0x614000b2, 0x614008aa}`.
Entry layout: **`26 B` = `char name[24]` (NUL-padded ASCII) + `u16 tid` (LE)**, terminated by `{"0", 0}`:

| CPU | Table address | Entries | Notes |
|---|---|---:|---|
| CPU0 | `0x613feff0..0x613ffe76` | 142 | Entry 0 = `137:DBG_OUT`, then `1:BOOT_CPU0`..`136:ACC_SENS_MAIN`, `138:CPUCONN_CPU0`..`142:PWR_STANDBY`. **No `ICTLOG` task.** |
| CPU1 | `0x614000b2..0x6140079a` | 67 | Entry 0 = `38:DBG_MESSAGE_CPU1`, then `1:BOOT_CPU1`..`37:WIFI_MNGR_REBOOT`, `39..43`, `71:AVM_DMY_AUDIO`, `72:DSP0`, `73:DSP1`, `44..64:AVMDL_THREAD00..20`. |
| CPU2 | `0x614008aa..0x61400b9c` | 28 | `1:BOOT_CPU2`..`28:AVM_IF_VIDEO`. |

Complete E140 task maps (ready for `e140_crash.py`):
- **CPU0 (142):** `1:BOOT_CPU0, 2:DCFPROC_SUB, 3:WIFI_REMOCON_THROUGH, 4:TPC_CAMC, 5:ADJ, 6:ADJSLF, 7:AUD_WATCH_DOG, 8:BAS_MAIN, 9:BAS_RCU_SRV, 10:BCHK_BATT, 11:BCHK_MAIN, 12:CAM_MAIN, 13:DPS_MAIN, 14:FACE_FD, 15:FACE_MAIN, 16:FILECLBK, 17:FILEFGND, 18:FIRMUP_SRV, 19:HPROC_PROC, 20:IMG_PRECON, 21:LENS_FIRM_UP, 22:LENS_FLASH, 23:PER_CCD_TEMP_MAIN, 24:PER_IN, 25:SYS_WDT, 26:PLAY_IMAGE, 27:PLAY_LOAD, 28:PLAY_MAIN, 29:PLAY_SOUND, 30:REC_FILE, 31:REC_IMAGE, 32:REC_MAIN, 33:REC_PREPRO, 34:REC_SOUND, 35:SAICAS, 36:SC_TTIMER, 37:SERV_MAIN, 38:STB_CHARGE, 39:TPC, 40:TPC_DATA, 41:UI_OUT, 42:USRSTART5, 43:USRSTART2, 44:USRSTART4, 45:USRSTART3, 46:USRSTART_LOAD, 47:PROCLOG, 48:DISP_FRAME, 49:AUD_LATE_RISER, 50:BTSTK_TSKID, 51:BTTIM_TSKID, 52:BTEVU_TSKID, 53:BTAPL_TSKID, 54:BT_CTRL, 55:BTIAP_TSKID, 56:OBEX, 57:OBEX_ACP, 58:DISPLAY, 59:EFFECT, 60:EFFECT_EXE, 61:HIGHLEVEL_MAIN, 62:CA_MAIN, 63:PER_ROTATE, 64:PTPCOM, 65:PTPASYNC, 66:TPC_LANG, 67:C3D, 68:EYEFI, 69:PER_EYE_SENSOR, 70:C3D_EXE_BRIDGE, 71:SPC_TIMER, 72:ISEQ_MAIN, 73:MDET_CALC_FLAME_VECTOR, 74:AVM_FILE_IF, 75:HDMITOP_CEC, 76:AUTOMATIC_DIMMER, 77:REC_PRE_I1, 78:MOVP_MAIN, 79:MOVP_VIDEO, 80:MOVP_AUDIO, 81:MOVE_MAIN, 82:MOVE_VIDEO, 83:MOVE_AUDIO, 84:ALBM_MAIN, 85:PER_SLOPE, 86:SPC_MAIN, 87:REC_PRE_V1, 88:FIRMUP_CLI, 89:AUD_COPY_DATA, 90:AUD_MAIN, 91:TOUCHPANEL, 92:UI_IN, 93:PER_PCONT, 94:USR_FAST_APP, 95:BC_MAIN, 96:EXP_MOVIE, 97:FCS_MOVIE, 98:LENS_ASKDATA, 99:LENS_COMMAND, 100:LENS_MAIN, 101:PC_EVENT, 102:PC_HOSTCOM, 103:PC_PCMRECLINK, 104:PC_PTP, 105:PC_UAM, 106:PC_USB, 107:PC_USBSRV, 108:REC_VIEW, 109:STB_EXTERNAL, 110:STB_SEQ, 111:TAKE_EXPOSE, 112:TAKE_FOCUS, 113:TAKE_FUNC, 114:TAKE_FUNC_CP, 115:TAKE_MAIN, 116:FIRMUP_LED, 117:REC_EXT, 118:ZOOM, 119:ISEQ_CPU, 120:TAKE_MOV, 121:TPC_CAMC_FILEADD, 122:TAKE_MAIN_CP, 123:MOVE_TRIM, 124:MOVE_FILEREAD, 125:MOVE_FILEWRITE, 126:PLAY_DECODE, 127:PLAY_LOAD_DRAW, 128:TAKE_PROXY, 129:REC_PROGRESS, 130:MOVE_TIMELAPSE, 131:ACC_MAIN, 132:PLAY_SOUND_BGM, 133:ISEQ_SUB, 134:ISEQ_SWPA_PROC, 135:ISEQ_SWPA_POS, 136:ACC_SENS_MAIN, 137:DBG_OUT, 138:CPUCONN_CPU0, 139:CPUCALL_CPU0, 140:S_SHELL, 141:U_SHELL, 142:PWR_STANDBY`
- **CPU1 (67):** `1:BOOT_CPU1, 2:C3D_EXE, 3:SCHEAP_DEBUG, 4:C3D_UPDATE, 5:WIFI_MNGR, 6:WIFI_REMOCON_PROXY, 7:WIFI_RELEASE_PUSH, 8:IMGPRO_MDL_WORK, 9:AVM_COM, 10:AVM_P1_VIDEO, 11:AVM_P2_VIDEO, 12:AVM_P1_AUDIO, 13:AVM_P2_AUDIO, 14:AVM_FILE_MAIN, 15:CONTEST_CPU1, 16:FACE_BEAUTY, 17:WIFI_REMOCON_CGI, 18:WIFI_REMOCON_THROUGH_IS, 19:FILEISCAM, 20:WIFI_ISC_BSDAPI_RX, 21:WIFI_ISC_BSDAPI_TX, 22:USRSTART_LOAD_1, 23:WIFI_STREAM, 24:WIFI_STREAM_SND, 25:WIFI_STREAM_PIC, 26:FCS_IMG_2NDCPU_MAIN, 27:BLE_HDLR, 28:SYS_CA9_PWR_MNG, 29:WIFI_ISC_HTTPD_CGI_TX, 30:WIFI_ISC_HTTPD_CGI_RX, 31:WIFI_ISC_HTTPD_CGI_MAIN, 32:PTPIP, 33:PTPIP_CDC, 34:PTPIP_EVC, 35:WIFI_MNGR_REC, 36:BLE_MAIN_HDLR, 37:WIFI_MNGR_REBOOT, 38:DBG_MESSAGE_CPU1, 39:CPUCONN_CPU1, 40:CPUCALL_CPU1, 41:S_SHELL_CPU1, 42:ASH_RECEIVE_SHELL, 43:U_SHELL_CPU1, 44..64:AVMDL_THREAD00..AVMDL_THREAD20, 71:AVM_DMY_AUDIO, 72:DSP0, 73:DSP1`
- **CPU2 (28):** `1:BOOT_CPU2, 2:MVR_MAIN, 3:MVR_MOVIE, 4:CONTEST_CPU2, 5:MVR_IMG1, 6:MVR_CALC, 7:MVR_IMG2, 8:MVR_ENC, 9:EXP_MOVIE2, 10:MVR_IMG_POST, 11:MVR_WIFI, 12:MVR_RECVIEW, 13:AUD_LEVEL_MONITOR, 14:MDET_CALC_MAIN, 15:MDET_EVENT_SEND_CPU2, 16:WB_MOV, 17:SDET, 18:REC_MAIN_CPU2, 19:REC_PRE_V1_CPU2, 20:REC_VIEW_CPU2, 21:USRSTART_LOAD_2, 22:MOVP_AUDIO_SUB, 23:MVR_EXEC, 24:CPUCONN_CPU2, 25:CPUCALL_CPU2, 26:S_SHELL_CPU2, 27:U_SHELL_CPU2, 28:AVM_IF_VIDEO`

---

## 6. Heap Pools, File APIs, and E140 `P` Block (`analysis/guess`)

### 6.1 Heap & File APIs
- **`malloc` (`0x60022782..0x600227b4`):** `d0 <= 128` → Class 0, `<= 2048` → Class 1, `<= 16384` → Class 2 (9,396 B `CRASH.BIN` copy is Class 2). Returns `a0`, ends `ret [],4` (`0x600227b1`).
- **`free` (`0x600227b4..0x60022804`):** `a0` ptr, ends `ret [],4` (`0x60022801`). Exact pool bounds verified in `free` and `0x60026764`:
  - Class 0 (`<= 128 B`): **`[0xa1bce7c0, 0xa1bd6d40)`** (34,176 B)
  - Class 1 (`<= 2048 B`): **`[0xa1f8d800, 0xa1f98540)`** (44,352 B)
  - Class 2 (`<= 16384 B`): **`[0xa1dd8d40, 0xa1e85800)`** (707,264 B)
- **`fopen` (`0x60634d6b..0x60634d74`):** `a0` path, `a1` mode → `a0` FILE*; `ret [],4` (`0x60634d71`).
- **`fclose` (`0x60634d74..0x60634df0`):** `a0` FILE* → `d0`; `ret [d2,a2,a3],16` (`0x60634ded`).
- **`fwrite` (`0x60634df0..0x60634e7e`):** `a0` buf, `d0` size, `d1` count, `a1` FILE* → `d0`; `ret [d2,d3,a2,a3],24` (`0x60634e7b`).

### 6.2 E140 `P` Block vs E-P7 (`GDIA`) & C2 Hook Point
On E140 (`port/patches/feature_sd_loader/sd_loader.s`, `port/patches/feature_art_ux/art_ux.s`):
- `STATE_LO = 0x622ca680`: single 32-bit word holding `u16 HLS_TID` (`+0`) and `u16 p_handle_u16` (`+2`).
- Validation (mirrors `p_get`): `h = (u16)(0x622ca682)`; if `h == 0` → invalid; `P = 0xa1b00000 + (h << 7)` (128-byte aligned); must satisfy `0xa1f8d800 <= P < 0xa1f98440` (`pool1_hi - 256`); magic `(0,P) == 0x50343145` (`'E14P'`), handle echo `(4,P) == h`.
- `P` layout (256 B total; `feature_halation_cpu` stores nothing in `P`, and E140 has no `GDIA` grain record):
  - `+0` u32 `'E14P'`, `+4` u16 `handle`, `+6` u8 `sd_state` (`0` trying / `1` loaded / `0xff` failed), `+7` u8 `sd_tries`
  - `+8` u32 `looks_ptr`, `+12` u32 `looks_meta`, `+16` u32 `apply_count`, `+20` u32 `hsl_count`, `+24` u32 `raw_ptr`
  - `+28` u8 `lg_on`, `+29` u8 `lg_sig`, **`+30..+31` unused (2 B)**, `+32` u32 `lg_count`, `+36` u32 `lg_last_apply`
  - `+40` u32 `P_RING_IDX`, `+44..+47` unused (4 B), `+48..+239` `P_RING_BUF` (4 × 48 B UTF-16LE), `+240..+247` `P_SCP_RECT`, `+248` `P_SCP_MOVED`.
- **Recommended E140 record adaptation (keeping the exact 3,132-B slot / 9,396-B file layout):**
  - Store `P_LOOKS_PTR` (`(8,P)`) in `O_GPTR` (`+0x3c`) when `P` passes the `'E14P'` check (else `0`).
  - Copy **`P[0..128]`** directly into the 128-B `O_GRAIN` / `O_PSTATE` region (`0x9bc..0xa3c`, 32 words) whenever `P` is in-range & `'E14P'` (setting `F_PH`, `F_PM`, and reusing `F_GP`/`F_GM` or documenting `F_PM` as `P[0..128]` copied).
- **C2 (`cl_first`) trigger on E140:**
  - `feature_sd_loader`'s `sd_gate` (`sd_loader.s:189-234`, Sec 3 tail `0x605b1900`, entered from `appevent_any` `0x602d70a6` once `COPIED == 0x1ff`, `MEDIA_STATUS == 0xf000`, and `tid == HLS_TID`) runs automatically on boot as soon as the SD card mounts (no half-press required!).
  - Hook `sd_gate`'s `call looks_load,[d2,d3,a2,a3],36` (or `call debug_log,[d2,d3,a2,a3],36`), or call `cl_first` from `sd_gate` using `P+30` (`u8 crash_checked`, zero-initialized by `p_ensure`) as a once-per-boot guard, gated on `P.sd_state == 1` (confirming `C:\EM10MOD\` exists on the card before clearing RAM marks, so a card without `EM10MOD` never loses a waiting crash record). Output path: **`"C:\\EM10MOD\\CRASH.BIN"`**, mode `"w"`.

---

## 7. Uncached RAM Scratch Region (`R = 0xa2ae8100`, `analysis/guess`)

Need: `3 × 3,132 = 9,396 B` (`0x24b4` B), uncached, 4-byte aligned, untouched by boot `.bss` clears and stock firmware.

**Memory map around `0x62ae8000` (verified by full `0x100` scan + disassembly):**
- `0xa21caf00..0xa2794b88`: Main `.bss` (zeroed at `0x60020074` by `hw_fill_zero`).
- `0xa26c1b00..0xa27f8000`: Non-cacheable window `NACH(0)` (`0x60020163..0x60020175`, size `0x136500`).
- `0xa27f3500..0xa2971cf0`: Shared heap / IPC / flash buffers.
- `0xa2a78000..0xa2ab8000` & `0xa2ab8000..0xa2ac8000`: Flash parameter banks (`0x6005dbca`, `0x6005dc38`).
- `0xa2ac8000..0xa2ae8000` (128 KiB): Flash block scratch (`0x600209eb..0x60020a21`). Ends **exactly at `0xa2ae8000`**.
- `0x62ae8000..0x62ae80c0` (192 B): CPU0/1/2 NMI register frames.
- **`0x62ae80c0..0x63000000`: no code literal points into `0x62ae8100..0x62aea5b4` (`analysis/guess`), but the range is NOT "completely unreferenced".** A buffer is described in `.data` words `0x6002e040..0x6002e050`: **`0x62fe0000` (physical `0x22fe0000`), size `0x20000` (128 KB), in use** (reached through `0x61b21000` by Sec 7 code `0x6136a4c1`, `0x6136bf07`). It lies 5 MB above the record, so no overlap, but it shows that a scan of code literals alone misses data-described buffers. Corrected claim: nothing found that overlaps `R`; evidence is weaker than first stated.
  - Full-image scan of `fc <op> <imm32>` literals found 0 references in `[0x62ae80c0, 0x62fe0000)` through the cached, uncached or physical alias (two false hits verified as mid-instruction / jump-table data).
  - Buffers whose address is computed at run time or set by DMA hardware (4K video, bursts, Wi-Fi) are NOT excluded; ARM Linux (Wi-Fi) is loaded at `0xc0000000` with its own memory window (`analysis/guess`).
  - Boot zero-clear: `hw_fill_zero` has only 2 callers (sensor `.bss`, main `.bss` ending at `0x62794b88`); CPU1/CPU2 boot do no DRAM clear. Whether the boot program clears DRAM, and whether it survives a watchdog reset, is unknown until a camera test.
  - Guard word (boot-loop guard): `0xa2aea5b4` (4 B right after the 3 slots; 'WRIT' while a CRASH.BIN write is in progress).

**Recommendation:** **`R = 0xa2ae8100`** (`0xa2ae8100..0xa2aea5b4`, 9,396 B; 64 B guard after NMI frames, >5.1 MB headroom before `0xa3000000`). **Must be write-probed in `om-emu` during implementation (`AGENTS.md` Rule 7)**; whether DRAM retains contents across a hardware WDT reset on real hardware remains unknown until `camera-tested`.

---

## 8. As-Built Placement (`--layout v2` vs `--layout legacy`)

| Component | Exact Size | `--layout v2` placement | `--layout legacy` placement |
|---|---:|---|---|
| `hk` in-place gate (C0) | **34 B span** (22 B live) | In place at `nmi_handler` `0x60059aab..0x60059acd` (`btst 0x01,(0xa272e474)` = Sec 1 bit 0) | Same span (`btst 0x20,(0xa272e474)` = Sec 6 bit 5) |
| `cl_nmi` (C1) | **594 B** | **Sec 1 tail `0x60210080..0x602102d2`** (8 B head guard; >1,250 B still free in Sec 1 tail for gates and `#38` XPan's 7-B list at `0x602107f8`) — captures faults from Sec 1 onward | **Sec 6 ext `0x61228800..0x61228a52`** (window `0x61228800..0x61229000` reserved in `SEC6_EXT_WINDOWS`) — captures all post-Sec-6 faults without touching legacy Sec 1 tail |
| `cl_first` + strings (C2) | **244 B** | **Sec 6 ext `0x61228c00..0x61228cf4`** (called via 5-B `jmp E140_CL_FIRST` replacing `sd_gate`'s 5-B `call debug_log` when `ENABLE_CRASH_LOG=1` → 0 B size change to `feature_sd_loader`, 0 B diff when disabled) | Same fixed address `0x61228c00..0x61228cf4` |

- `e140.json` allows the 34 B NMI span `0x60059aab` only for builds that include `feature_crash_log` (`only_with`; `cfg_allow_sites(cfg, modules)`), so every other build still refuses an edit there (negative test in `verify_crash_log_emu.mjs`). There is no Sec 0 padding edit. `cl_nmi` in v2 keeps its fixed address `0x60210080` (reserved: the edit audit refuses any overlapping edit, tested; the gate allocator packs the other gates around it).
- `feature_crash_log/patch.py` enforces every stock-byte check (§9), linear `nmi_handler` decode, zero `call`/`ret`/`mul`/`div`/`setlb`/`clr aN`/`0xfb` in C0/C1, strict store audit, and exact exit replay.

---

## 9. Ready-to-Use Stock Verification Table (`NEED`, all `analysis/guess`)

Every byte string below was read directly from stock E140 v1.1 `0x100` (`base 0x60020020`):

| Address | Stock Hex Bytes | Verification Meaning |
|---|---|---|
| `0x60020068` | `fccd884b79a2fccc00af1c62ddf9030000e04c` | Boot `.bss` clear `0x621caf00..0xa2794b88` (zeroes `COPIED` `0xa272e474`) |
| `0x600201db` | `fccc00080d60fc8180d91862fcdc00006b40fcdd000003a0fcc00000fd9fcd5512f020` | Stage-0 loads `0x60030000..0x600d0800` from flash `0x406b0000` |
| `0x600219d5` | `6070a000c807db70a000d9de0000` | `wdt_hw_set` tail: returns `d0 = 0` with flags from `cmp 0,d0` |
| `0x60022782` | `fac88000c505` | `malloc`: `<= 128 B` is Class 0 |
| `0x600227b1` | `df0004` | `malloc`: `ret [],4` |
| `0x600227b6` | `fcc8c0e7bca1c40dfcc8406dbda1c605` | `free`: Class-0 pool `[0xa1bce7c0, 0xa1bd6d40)` |
| `0x600227c9` | `fcc800d8f8a1c40efcc84085f9a1c606` | `free`: Class-1 pool `[0xa1f8d800, 0xa1f98540)` |
| `0x600227dd` | `fcc8408ddda1c413fcc80058e8a1c60b` | `free`: Class-2 pool `[0xa1dd8d40, 0xa1e85800)` |
| `0x60022801` | `df0004` | `free`: `ret [],4` |
| `0x60045864` | `178001f29cfca574e472a2f214fc8174e472a2df` | `load_section`: sets bit `id-1` of `COPIED` (`0xa272e474`), then `ret` |
| `0x60055250` | `fc812080ae62fc803080ae62` | NMI stub CPU0: `d0 -> +0x20`, `a0 -> +0x30` |
| `0x60055293` | `5800fc810880ae625804fc810c80ae623cfc800480ae62` | NMI stub CPU0: `(sp)->+8`, `(4,sp)->+0xc`, `sp->+4` |
| `0x600552c0` | `fc816080ae62fc807080ae62` | NMI stub CPU1: `d0 -> +0x60`, `a0 -> +0x70` |
| `0x60055330` | `fc81a080ae62fc80b080ae62` | NMI stub CPU2: `d0 -> +0xa0`, `a0 -> +0xb0` |
| `0x6005616f` | `fca40800009a` | ADDEC handler CPU0: ADDR (`0x9a000008`) |
| `0x60056182` | `fca40c00009a` | ADDEC handler CPU0: R DATA (`0x9a00000c`) |
| `0x60056195` | `fca41000009a` | ADDEC handler CPU0: W DATA (`0x9a000010`) |
| `0x600561a8` | `fca41400009a` | ADDEC handler CPU0: STATUS (`0x9a000014`) |
| `0x600561f8` | `fca40801009a` | ADDEC handler CPU1: ADDR (`0x9a000108`, `+0x100` stride) |
| `0x6005627a` | `fca40802009a` | ADDEC handler CPU2: ADDR (`0x9a000208`, `+0x200` stride) |
| `0x600589d9` | `fc81b000f08f` | `sys_down_req`: writes `XCODE` (`0x8ff000b0`) |
| `0x60059aa2` | `8001dd077ffcff0000` | `nmi_handler`: `mov 1,d0; call wdt_hw_set,[],0` |
| `0x60059aab` | `fcdcfc740760dd4e8afcfff01c` | **C1 site:** `mov 0x600774fc,a0; call dbg_printf,[d2,d3,a2,a3],28` |
| `0x60059ab8` | `3250801e` | `nmi_handler`: `cpu = (0x8050), exthu` |
| `0x60059acd` | `fca00c631a62fccf0080ae62f8601018` | `nmi_handler` CPU0: TCB `0x621a630c`, frame `0x62ae8000`, `tid = exth (16,TCB)` |
| `0x60059af6` | `fca084166662fccf4080ae62f8601018` | `nmi_handler` CPU1: TCB `0x62661684`, frame `0x62ae8040`, `tid` |
| `0x60059b1f` | `fca09cc06762fccf8080ae62f8601018` | `nmi_handler` CPU2: TCB `0x6267c09c`, frame `0x62ae8080`, `tid` |
| `0x60059c18` | `300089` | `nmi_handler`: `NMIINTREG` (`0x8900`) |
| `0x60059c28` | `304480` | `nmi_handler`: `SYSERRREG` (`0x8044`) |
| `0x600668c1` | `305080fcdcf05f71a21c54f300` | `bus_modeget`: window mode array `0xa2715ff0` (3 words) |
| `0x603ec95c` | `fca490086aa2` | REC abort word `0xa26a0890` |
| `0x603f1d0d` | `fb154804fcc19c086aa2` | Capture history ring: `0x448 B` × 2 at `0xa26a089c` |
| `0x603f98bd` | `fca5a41a6aa2` | REC working block pointer `0xa26a1aa4` |
| `0x60634d6b` | `00cd9b13f02cdf0004` | `fopen`: `ret [],4` |
| `0x60634ded` | `dfb010` | `fclose`: `ret [d2,a2,a3],16` |
| `0x60634df0` | `4704878293` | `fwrite`: `a0` buf, `d0` size, `d1` count, `a1` handle |
| `0x60634e7b` | `dff018` | `fwrite`: `ret [d2,d3,a2,a3],24` |

---

## 10. Verification & Status (`emulator-only`)

- **Done (`emulator-only`)**, `node port/scripts/emu_harness/verify_crash_log_emu.mjs` (ALL PASS):
  1. RAM write-probe: the 9,396 B record plus the 4 B guard word at `0xa2ae8100` are filled **before the first emulated step (before boot)** and read back through the uncached alias and the cached alias `0x62ae8100` after every step: boot, S1/S2, menu, playback, a back-to-back 3-shot burst approximation and the record button (`rec`). 0 bytes modified.
     **What this cannot cover:** 4K video, real burst buffers, Wi-Fi, USB, hardware DMA and anything the emulator does not model; all of these stay open until a camera test. It also says nothing about whether DRAM keeps its contents across a real watchdog reset.
  2. Gate (`hk`) and `cl_nmi`, v2 and legacy: the closed gate leaves `d2,d3,a2,a3,sp,lir,lar` equal to a stock run (stock run executes both debug prints) and leaves `d0,d1,a1`, MDR and the record RAM untouched, for CPU0/1/2 and unknown CPUs; the open gate gives exact slots for CPU0/1/2, 6 fault causes, 16 pointer/SP guards, re-entry counting, BRSH anti-loop. The gate reads bit 0 (v2) or bit 5 (legacy) of `COPIED`: closed masks `0x000/0x1fe` (v2) and `0x000/0x01f/0x1df` (legacy), open at the minimum bit.
  3. `cl_first` on a real om-emu FAT32 card: no record, flush of CPU0+CPU2, BRSH flush, no `LOOKS.BIN`; **boot-loop guard (C2-5)**: guard word set at boot together with fresh marks: guard and marks are cleared and no `CRASH.BIN` is written. The crash inside `fwrite` itself is simulated by that state; it was not forced in the emulator.
  4. Decoder `e140_crash.py`: full decode, `--spec` symbolisation, damaged/busy, task tables; **planned watchdog reboots** (cause `WATCHDOG_TIMEROVER` with the PC at one of the stock spins listed in the #142 safety review (git history) section 6) are labelled "PLANNED WATCHDOG REBOOT, NOT a crash". Limit: the logger keeps the first record per CPU, so a planned reboot record can still hide a later real crash until it is written to the card. The decoder prints a WARNING when the record's "later entries" counter holds a non-planned NMI; it cannot recover the lost record. The spin addresses are `analysis/guess`.
  5. Config scope: the NMI span is allowed only in builds with `feature_crash_log`; an edit there is refused otherwise; the Sec 0 padding is refused in every build; an edit overlapping the fixed v2 `cl_nmi` is refused.
- **Pending (`camera-tested`):** everything in section 11. No camera build exists yet: the earlier recipe `v0.5.0-crashlog` was never flashed and is deleted.

---

## 11. Camera checklist for a future crash-log test build (to be recorded in `phase4_hardware.md` by whoever flashes)

Build with `build_em10iv.py --release <tag> ... --crash-log` (v2). Pre-flight as in `AGENTS.md` (100% battery, labelled restore SD with `restore/E1409999.BIN`, never power off while the LED is solid). The card needs `EM10MOD/LOOKS.BIN` or no `CRASH.BIN` is ever written.

1. **Restore first:** with the build flashed, do an `OK + Power` restore from the restore card and confirm the stock firmware comes back; then re-flash the test build.
2. **Cold boot in every mode:** power on from off in P, A, S, M, Auto/scene, video and playback-only start; each must reach live view / the menu normally. Repeat with a card without `EM10MOD` and with no card.
3. **Normal use, no crash:** 20+ stills incl. S1/S2, menus, playback, a Setup page, Wi-Fi off. Power off, remove the card and look for `EM10MOD/CRASH.BIN`.
4. **4K video:** record 1+ min of 4K, play it back; no `CRASH.BIN` expected.
5. **Burst:** a long sequential-H burst until the buffer fills.
6. **Power off and on** several times, incl. right after a burst and right after video, then check the card again.
7. **Wi-Fi/Bluetooth** connect once (this is where the record area could be written by something unknown).
8. **A `CRASH.BIN` without a crash is a finding, not a success:** it may be a planned watchdog reboot (decoder says so), or stale/random RAM, or a write by 4K/burst/Wi-Fi to `0xa2ae8100`. Report which step preceded it. If the first boot after a mode change always creates one, treat it as the planned-reboot case.
9. **If the camera crashes/reboots on its own:** boot again, wait ~10 s with the shooting card in, then read `EM10MOD/CRASH.BIN`. If none: RAM did not survive the reset (harmless, the logger is then useless on this body).
10. **Decode:** `python3 port/scripts/e140_crash.py CRASH.BIN --spec port/releases/<tag>/edits.json` (the spec verifies the build tag and names Caduceus code). Check `cause`, the PLANNED label, `PC`, `task`, the `later` line and the stack.
11. **Record in `port/docs/test_logs/phase4_hardware.md`:** build tag, per step PASS/FAIL, any `CRASH.BIN` (attach), and whether a boot ever looped (a loop with the card removed ending = guard/record problem; report at once).
