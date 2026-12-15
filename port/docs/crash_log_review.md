# Safety review: crash logger (#142, `feat/142-crash-log`, 523e944..4d47560)

Independent review, 2026-12-15. Read only: nothing was built, run in om-emu or changed. All findings are `analysis/guess` (own disassembly of
stock `0x100` and of the bytes in `port/releases/v0.5.0-crashlog/edits.json`) unless marked otherwise. Status: finished.

**Verdict: safe after the changes in section 7.** No way was found for it to brick the body or block a restore. Open points: one rule 5
decision for the user, one boot-loop path in the SD write, false records after planned reboots, and wrong claims in `crash_log.md`.

| Question | Answer |
|---|---|
| 1. Protected areas | Rule 4: complies. Rule 5: the gate hole is not a section tail, so it **needs the user's decision** (or the in-place gate, 1.3) |
| 2. Failure behaviour | Safe. The stock handler never returns, so there is no recoverable NMI to break |
| 3. RAM area | No owner found, but the evidence is weaker than claimed; surviving a reset is unknown |
| 4. SD write | Fixed size, fails silently, but **can cause a boot loop** if the write itself crashes |
| 5. Space | The gate allocator already places gates around `cl_nmi`; everything fits in v2 by calculation, not by a build |
| 6. Other | Registers, MDR, flags and opcodes are fine; planned watchdog reboots create false records |

## 1. Protected areas
### 1.1 Stock bytes changed
| Bytes | Owner |
|---|---|
| `0x60059aab..0x60059ab1` (6 B, `mov 0x600774fc,a0` -> `jmp 0x600cb320; nop`) | `nmi_handler` `0x60059a9d`, ordinary resident Sec 0 code |
| `0x600cb320..0x600cb33b` (27 B, was `0xFF`) | padding between `0x600c8010` and the CPU2 vector page `0x600d0000` |

Not touched: reset head (`0x60020020..`), NMI vectors (`0x60030008`, `0x60050008`, `0x600d0008`), NMI entry stubs (`0x60055250`, `0x600552c0`,
`0x60055330`), the vector setup (`0x8000..0x801c`), the loader, and all flash code.

### 1.2 Is the hole really loaded and unused?
- **Loaded: yes.** One flash read in the reset head (`0x600201e7..0x600201f9`) copies `0x60030000..0x600d0800`. The same read brings in
  `nmi_handler` itself and the loader word `0x600457cc`, whose patched value is `camera-tested` in every release since v0.3. If the handler is in RAM,
  so is the gate. This is not an inter-section gap (the uncopied gap starts at `0x600d0800`).
- **Unused: no reference found.** My scan of every `fc`-prefixed 32-bit literal found none into `0x600c8000..0x600d0000` as a cached or
  physical address; the uncached hits (`0xa00cc80f` etc.) are not plausible pointers. Boot stacks are in IRAM (`0x470007fc`), not here.
- **Compared with the rejected `0x600d00a0`:** that range is in the same page as the CPU2 exception stubs. The gate is 19.2 KB below that page.
  "Copied by the reset head" applies to both, but also to all resident code we already patch, so it does not decide the question alone.
- **Rule 5 says "section tails only".** This hole is neither a proven tail nor the Sec 6 extension, and no camera build has used it.

### 1.3 Alternative without the hole
The gate fits in the handler itself, over two debug-console prints: `0x60059aab..0x60059acd` is 34 B, and
`btst 1,(0xa272e474)` (7) + `beq` (2) + `jmp cl_nmi` (5) + the displaced `mov (0x8050),d2; exthu d2; cmp 0,d2; bne 0x60059ae5` (8) is 22 B.
A scan found no branch, call or pointer into that range (the one raw hit, `0x60053f90`, is inside a `mov`). Cost: two console messages.
Not assembled or run; needs its own emulator test.

### 1.4 Recovery and update path
- The updater is part of `0x100`: file code in Sec 2 and Sec 6 (`DCOLYMP` at `0x604d867d`, `0x60f1a2a7`), control code in Sec 1 (`0x601e6d40..`).
  No other component in the stock file contains that string. So an update may run with this resident code in place.
- After a successful update it prints "Reboot Soon...", sets the watchdog to 1 and spins (`0x601e703d..0x601e7046`). If that expiry raises
  an NMI first, **the updater's reboot passes through the hook**. By then flashing is finished, and the hook only adds RAM writes before the stock spin.
- The updater does not read the changed bytes. Whether `OK + Power` starts this code or a separate boot program was not traced. `camera-tested`
  evidence: restore worked on a build that looped in every mode (`v0.3.0-bootdiag`), but that build did not patch the NMI handler.

## 2. Failure behaviour
Stock first sets the watchdog to 1 (`0x60059aa4`), prints, and ends in `bra 0x60059cec` (itself). **Every NMI already ends in a watchdog reset.**

| Case | Result |
|---|---|
| Before `.bss` clear / before resident code is copied | No difference from stock: handler and gate arrive in the same copy; `.bss` clear (`0x60020074`) zeroes COPIED before that |
| Before or during the Sec 1 copy (v2) | Bit 0 is set only after the copy (`0x6004586f`), so the gate stays closed: stock path, no record |
| Before or during the Sec 6 copy (legacy) | Same with bit 5. Crashes before Sec 6, i.e. most boot loops, leave no record in legacy |
| Second fault inside the logger | The slot is already `BRSH`, so it goes straight to the stock handler. No loop |
| Corrupted stack | Uses 28 B below sp, the same as the stock call right after it. The stack copy checks alignment and range first |
| Other CPU | Separate slot per CPU, no locks or waits. Unknown CPU id: skipped |
| Bus stuck | A read can stall, as in stock; the watchdog was armed before the hook |

- The logger never writes a watchdog register, so it cannot stop the reset. It does about 2,500 word accesses (copy plus checksum): estimated
  milliseconds at most, of a limit that is about 1 s.
- It reads `0x9a000008..14` (bus error registers) before the stock interrupt handler does. Side effects of those reads on hardware are unknown.
- The gate bits match the order 1..9 in `load_order_check.md`. `cl_first` (Sec 6) is reached from Sec 3 only after `COPIED == 0x1ff`.

## 3. RAM `0xa2ae8100..0xa2aea5b4`
- **No owner found.** No code literal points into it through the cached, uncached or physical alias. Neighbours below: flash buffer
  `0xa2ac8000` + `0x20000` (ends exactly at `0xa2ae8000`), then the NMI frames to `0x62ae80c0`. All three `malloc` pools are elsewhere.
- **The claim "`0x62ae80c0..0x63000000` completely unreferenced" is wrong.** The `.data` words `0x6002e040..0x6002e050` describe a buffer at
  `0x62fe0000` (physical `0x22fe0000`), size `0x20000`, used through `0x61b21000` by Sec 7 code (`0x6136a4c1`, `0x6136bf07`). It is 5 MB above the record,
  so there is no collision, but it shows that a search of code literals alone misses buffers described in data.
- **ARM Linux (Wi-Fi) does not overlap, as far as traced.** It is loaded at `0xc0000000..` (`0x6005a44e..0x6005a4d0`), and its device tree gives it memory
  `0..0x2400000` plus a disk at `0x2400000..0x2aa0000`. That is another physical window than `0x20000000`, where the firmware lives.
- **Not excluded:** buffers whose address is computed at run time or set by DMA hardware (4K, bursts, Wi-Fi).
- **The om-emu probe is narrower than stated.** `verify_crash_log_emu.mjs:319` waits for boot and only then fills the pattern, so "untouched across
  boot" was not tested. The steps are two shots, menu and playback: no video, burst or Wi-Fi.
- **If the camera does use it:** the logger writes only after a fatal crash, so normal use is not harmed. The result would be a damaged
  or missing record. At boot `cl_first` writes there only if it finds a mark.
- **Survival across reset: unknown.** The firmware's own boot clear ends at `0xa2794b88`, but the boot program's DRAM setup is not in the update file.

## 4. SD write (`cl_first`, `0x61228c00`)
Runs once per power-on, after all sections are loaded, the card is mounted and `LOOKS.BIN` has been accepted.

| Situation | Behaviour |
|---|---|
| No mark in RAM | 3 reads, no file access |
| Mark found | Allocates 9,396 B, copies, clears the marks, opens `C:\EM10MOD\CRASH.BIN` with `wb` (replaces an older file), writes 9,396 B, closes, frees |
| No card, no `EM10MOD`, no valid `LOOKS.BIN` | Nothing is written; the marks stay |
| Out of memory | Marks stay; tried again at the next event |
| Open fails (write-protected) | Silent; the record is lost because the marks are already cleared |
| Card full | Write result is ignored: short or empty file, record lost |

- **Random RAM:** a write needs one of two exact 32-bit marks in one of three places (about 6 in 2^32). The checksum is not checked, so a
  partly decayed record is also written. The size is fixed, so the worst case is one useless 9 KB file.
- **Boot loop (must fix).** The marks are cleared before `fopen`, and the source says a failure "can never loop". That holds for an error code, not for a
  **crash or hang inside the write**: the NMI then stores a new record, and the next boot writes again, crashes again, and so on. This is
  most likely when the first crash was itself caused by the card or file system. Removing the card breaks the loop.
- The file calls and the calling context are the same as for `CADLOG.TXT`, which is `camera-tested` (`phase4_hardware.md` 2.2).
- **Rule 8:** met for missing or bad files; not met for the loop above.

## 5. Space
- `cl_nmi` at `0x60210080` is a constant (`C1_V2_AT`), but the gate allocator treats every edit as used space. In the crash-log recipe the
  gates moved to `0x602102d8..0x60210369`. The overlap with `v0.5.0-test-v2` exists only between separate builds. A real overlap stops the build.
- Sec 1 tail in v2 (1,928 B): `cl_nmi` 594 + guards 14, seven gates 177 (`test-v2`), XPan list 7, movie-rate gates 58: about 850 B.
  Roughly 1,000 B stay free for IR swap. Movie log is now patched in place.
- Sec 6 extension: `0x61228800..0x61229000` is not used by `feat/v050-xpan-tile` (`0x61229600..0x61229e00`) or by a fixed movie-rate window.
- **Not proven:** no build has all five together. Movie-rate does not fit in legacy, so the combination is v2 only.
- Merging with movie-rate and xpan-tile gives conflicts in `e140.json`, `modules.json` (movie-rate), `build_em10iv.py` and the test logs; the ones I read
  are additions side by side. Regenerate the logs and the `v0.5.0-crashlog` recipe after the merge.

## 6. Other checks
- **Registers, MDR, flags: correct.** Read from the recipe bytes: `cl_nmi` saves and restores d0-d3 and a0-a3 (a0 is reloaded with the displaced
  value), and has no call, `setlb` or other use of MDR. In `cl_first` the call frames match the callees, and `gate_exit` restores the saved registers.
- **Interrupts:** the mask is not changed; same state as the stock code that follows.
- **Cache:** the record is written and read uncached, with no cached use found. Frames of the other CPUs are read cached and can be stale
  (the decoder says so).
- **Opcodes:** decode cleanly, no `clr aN`. The gate's `btst imm8,(abs32)` (`fe 02`) also appears in stock code (e.g. `0x600f922f`).
- **Boot time:** nothing noticeable without a record; one 9 KB file write after a crash.
- **False records (should fix).** Stock reboots on purpose with "watchdog = 1, then spin" at `0x601e7046` (after an update), `0x6018c99e`, `0x6018c9e4`,
  `0x60630016`, `0x60767d15`, `0x60020887` and `0x60020985`. Each can look like a crash. Because the first record wins, a false one also hides a later
  real crash until it is written to the card.
- **Allowlist too wide.** `e140.json` `extra_sites` allows writes to `0x600cb320..0x600cb340` in every build, not only with `--crash-log`.
- **No camera checklist** for `v0.5.0-crashlog` was found in the branch's `phase4_hardware.md`.

## 7. Required changes
Before merge:
1. **User decision:** allow `0x600cb320..0x600cb340` as a named exception in rule 5, or move the gate into the handler (1.3).
2. **Stop the boot loop** (`cl_first.s.in`, before `call e140_fopen`): set a "write in progress" word in uncached RAM outside the slots, e.g. `0xa2aea5b4`,
   and clear it after `fclose`. If it is set at boot, clear it and all marks, and skip the write. Test with a crash forced inside `fwrite`.
3. **Limit the allowlist** for the gate slot to builds with `feature_crash_log`, as `probe_allow_ranges` does for probes.
4. **Correct `crash_log.md`:** section 7 (unreferenced range), section 10 (probe did not cover boot), and the "never loop" comment in `cl_first.s.in`.

Before flashing:

5. **Mark planned reboots** in `e140_crash.py`: cause `WATCHDOG_TIMEROVER` with a PC at one of the spins in section 6.
6. **Extend the RAM probe:** fill before boot, and add video, burst and Wi-Fi as far as om-emu supports them.
7. **Write the camera checklist**, including an `OK + Power` restore from this build.
8. **Build and audit the full v2 combination** after the merges (XPan, movie-rate, movie log, IR swap, crash log).

## 8. Unknown until a camera test
- Whether the RAM survives a watchdog reset. If not, the logger is harmless but useless.
- Whether the first watchdog expiry raises an NMI or resets directly.
- Whether 4K video, bursts or Wi-Fi write to the record area.
- Whether the camera shows a message when the card is write-protected or full.
- Whether `OK + Power` restore works from this build (no reason found why not).

## Done / Next steps
Done: all six questions. Next: the user's decision on item 1, then items 2-4 in `feat/142-crash-log`, then a second look at the changed code.
