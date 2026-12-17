# v0.5.0-rc2 PASM cold-boot loop: root-cause investigation (for rc3)

**Camera update (2026-12-15, `camera-tested`):** movie-log is the proven cause of the rc3 loop (`v0.5.0-rc3` looped, `v0.5.0-rc3-nolog` booted) and the prime suspect for rc2. Layout v2 without movie-log is untested on camera, so v2 is neither cleared nor blamed.

**Builder status (2026-12-15):** `build_em10iv.py` defaults to `--layout legacy`; v2 is opt-in and labelled experimental.

Status: **root cause not proven by static analysis** (2026-12-14). Many hypotheses refuted (section 1), ranked
open leads (section 2), and a camera bisection that settles it (section 3). Labels per AGENTS.md rule 9.
Input: `port/releases/v0.5.0-rc2/edits.json` applied to the cached stock `0x100` blob (all 470 `expect` fields
matched = the recipe is the image in `dist/v0.5.0-rc2/`). Helper used: a read-only patched-image disassembler in the
session scratchpad (not committed). Camera facts: phase4_hardware.md §25 (`camera-tested`).

## 1. What was checked and is proven sound (`analysis/guess`, from disassembly of the rc2 image)

### 1.1 Section gates (26 in rc2)
- Every gate is `fe 02 75 e4 72 a2 01` = `btst 1,(0xa272e475)` (COPIED bit 8 = section 9) / `beq +7` / `jmp target`
  / relocated stock path. Pools: Sec 2 tail `0x6055b690..0x6055b7fb` (13 gates), Sec 7 tail `0x61378c68..0x61378d5e`
  (11), Sec 6 ext `0x6122b000..0x6122b03c` (hookA/B). Every pool loads no later than its site's section.
- Every **fallback path** (the only gate code om-emu never executes, because om-emu has COPIED = 0x1ff) was
  disassembled from the image and compared with the stock bytes at the site: appevent_any, cc_wb, cc_sel, cc_hl,
  fs_hook, art_key, lv_mono, gamma, gr_wl, gr_alloc, gr_free, gr_sel, gr_c1, hl_wl, hl_w, hl_c11, SF-final ptr,
  sh_get, ir_e, rot_disp, rot_mat, ml_e, rs_e, hookA, hookB. All replay the displaced instructions exactly
  (conditional branches inverted correctly: e.g. art_key `blt`->`bge`+2 jmps, lv_mono `beq`->`bne`+2 jmps), resume
  at site+len, keep flags where the resume reads them (cc_hl `btst 2,d0` -> `beq` at `0x603bd33d`; gr_sel `cmp`),
  and touch no register, stack or MDR (relocated `call f,[regs],N` keeps the same reg list/frame; the callee returns
  into the gate, which then jumps back). No gate is reached with a live MDR it could clobber.
- No branch targets inside any hooked span (all 50 jmp-hook sites; rel8 window scan + d16/d32 xref; the only hits are
  mid-instruction false positives `0x602e711b`, `0x603ad9b3`, `0x60deb115`).
- COPIED is written only by `load_section` (`0x6004586f`, read-modify-write of `0xa272e474`, after the copy returns).
  Loader order in E140 (`0x60044ef0` / `0x60044f76`, one task): 1, 7, 2, 3, 4, 5, 6, 8, 9 [CORRECTION 2026-12-15: actual order is 1,2,3,4,5,6,7,8,9; see `load_order_check.md`]; with handshake waits on
  `0xa272e43c` bits 0x40, 0x4000, 0x10000, 0x80 (other boot tasks release them). So bit 8 set => Sec 6 incl. the +64 KiB
  extension (one `prm_flash_op` over `[0x60ba7000, 0x6122c000)`) has been copied.

### 1.2 Bit 8 is not "all sections usable" (difference noted, but not shown to matter)
`wait_section_loaded(n)` `0x6004587a` does more than the COPIED test: on first wait(n) it narrows the bus monitor
`0x99700000` (window `[start(sec n+1), end(sec 9)]`, disabled at wait(9) via `0x6005915f`), and runs the section's
constructor list (`0x6018dff8/dffa/e00f/e024/e039` for sec 1/2/4/5/6; sec 7's runs inside `load_section`,
`0x6004585d`) and sets the init mask `0xa272e470`. A gate therefore opens after the copy of Sec 9 but possibly
**before** wait(6)/wait(9) have run Sec 6 constructors / released the bus monitor.
- Bus monitor: E-P7 research (BOOTLOOP_T3) shows stock executes Sec 7 code inside the armed window, so it does not trap
  ordinary CPU access (`analysis/guess`, strong). Same structure on E140 (`0x6004585d` runs Sec 7 ctors in-window).
- This window existed identically in camera-tested v0.4.1 (sd_hook, cc_wb, gamma, grain, halation, hookA/B all gated on
  the same bit), and the core's actions need heap state P, which is only created by the SD loader behind the same
  gate. So the five newly gated core hooks behave like v0.4.1 once P exists, and fall back to stock before.

### 1.3 New-module hooks
- `ml_e` (`0x6122bc00`, site `0x6031c64e`, called once from `0x6033471f` as `call ...,[a2],4`; stock ends `retf`):
  reads `(352,a0)`, `(332,a0)`, `(19,a1)` only; MDR untouched; join `0x6031c678` correct.
- `rs_e` (`0x6122bc40`, site `0x602ac1c2`): only in the release prep `0x602ac09c` (callers `0x602ac02e`, `0x602ac8c2`),
  i.e. capture time, not boot. Dereferences `(60,*(0x6223d2d4))` (unchecked pointer) only when the stock decision is
  mechanical and drive/strobe/fpn conditions hold. Not a boot path.
- XPan stubs (Sec 6 sites -> Sec 6 ext, ungated, same section): register/stack contracts correct (af_sel's `d0` clobber
  is dead: stock reloads `(8,sp)` at `0x60dcf872`).
- XPan AF rows/cols chains `0x6066333c` / `0x606633ae` (Sec 4 code): rewritten compare chains; stock's miss path
  (error log `0x60061692` + default) is replaced by "miss -> 4:3 / 1:2 result". Behaviour change for unknown ids only.
- XPan `.data` edits (`0x60245f70`, `0x60252540..`, `0x60256fe4..0x602571a0`) sit in the Sec 1 gap's `.data` init
  blobs, copied to RAM by the reset head (space_sources.md §1) — legitimate, not a gap-placement violation.

### 1.4 Further refuted (`analysis/guess`)
- **Stale references after the v2 move:** every rc2 edit was scanned for abs32 words and d16/d32 branch targets that land
  in Caduceus space that rc2 leaves empty (old Sec 1 core, old halation tails). All hits are mid-instruction /
  table-data false positives (checked `0x6121bf46`, labels end pointer `0x6143a688` = blob bound). Sec 1 tail is
  0xFF in rc2 and nothing points into it.
- **rs_e unchecked pointer:** stock itself loads `(60,*(0x6223d2d4))` then `(6,..)` in the same release prep
  (`0x602ac116`, `0x602ac175`) before the site, so rs_e adds no new dereference. Release-only. Refuted as boot cause.
- **XPan S5 ratio switch** `0x6085b970/78` (jump table `0x60ae2828`, id-1 indexed): only the 7:6 / 6:5 cases change;
  new `bra 0x6085b98e` lands on an instruction boundary (16:9 tail). AF chains: see 1.3.
- **Relocated code calling not-yet-constructed stock code:** the moved core / cc_trim / gamma / ml / sh / ir blobs call
  only head code (`prop_getter` `0x6005e96f`) and Sec 2 resumes/functions (`0x603ba4d3`, `0x603bb28a`, `0x603bb8fd`,
  `0x603ba57e`). No call into Sec 5/6 stock code, so Sec 6 constructor state cannot be touched early by them.

### 1.5 New fact: stock's own "section usable" test is NOT the COPIED bit (`analysis/guess`, disassembly)
- `section_ready(n)` `0x60045761` = init mask `0xa272e470` bit n-1, set only at the end of `wait(n)` after the
  section's constructor list; `wait_section_ready(n)` `0x6004577a` spins on it (callers `0x60026c8a`, `0x600270ac`,
  `0x60044d96/dce`, `0x6018e990`, `0x60c38ce6`).
- Head code at `0x6005d61f..0x6005d642` spins on `section_ready(7)` before calling Sec 6 functions `0x60bda4de` /
  `0x60bda51e`; the logger samples `section_ready(9)` at `0x60061711`. So stock treats "copied" and "usable" as
  different states. Every Caduceus gate (v0.4.1 and rc2) opens on "Sec 9 copied", which can precede wait(6..9).
- Not shown to be the rc2 cause: the newly gated rc2 code does not call ctor-dependent stock code (1.4). It is a
  latent weakness of the gate predicate; hardening is cheap (section 4).

## 2. Conclusion so far: root cause NOT proven
Static analysis of the rc2 image refutes every gate/fallback, hook-ABI, load-order, stale-pointer and rs_e
hypothesis. What remains (ranked, all `analysis/guess`):
1. **ml_e firing at a PASM boot** (only new hook on the boot-time settings-message path; ART pm >= 100 can never
   match `rec68+32 == 3`, PASM can). Needs `A+332 == 1`: the movie-picture-mode message may be evaluated in PASM for the
   one-touch movie button. If it fires, live view switches to the never-camera-tested E140 effect id 2001 (OM-Log
   stage tables; the rc2 movie-Log test was aborted). Discriminator: which picture mode was set in PASM (3 = trigger).
2. **XPan stock-code/data edits on the PASM live-view path** (S1..S10 640-class blocks, S7..S9 CapThr LV output
   entries, S6 fit group, AF chains, `.data` LV/AF ratio pair): only ids 6/7 should reach them; unproven what ART LV uses.
3. **v2 relocation (core/halation in `0x61225000..`) + 5 new core gates**: analysed as behaviour-identical to v0.4.1
   (P-guarded), but the boot-window open/close transition during an already running PASM live view is new.

## 3. Proposed rc3 path (smallest safe step that yields proof)
- One camera session, cold boot P x2 and ART x2 each, using the **already committed, never-flashed** single-feature
  recipes (each = camera-good v0.4.1 legacy layout + one feature): `v0.5.0-test-flat` (movie_log),
  `v0.5.0-test-xpan` (xpan), `v0.5.0-probe-rs` (rs probe), plus one new `v2`-layout build with NO xpan / movie_log /
  rs_probe (isolates the relocation + 5 core gates). Note the PASM picture mode and Image Aspect before each boot.
- Shipping fallback if no time for bisection: rc3 = v2 layout without `--movie-log` and `--xpan` only if the bisection
  points there; do not ship on static reasoning alone (rule 9).

## 4. Hardening independent of the cause (builder/module)
- Gate predicate: test stock's readiness mask, not COPIED: `btst 1,(0xa272e471)` (init-mask bit 8 = wait(9) done,
  constructors of 1..9 run, bus monitor disarmed). Same 7-byte encoding class, zero registers, flags only, so every
  template is unchanged; `section_gate.COPIED_HI` -> `0xA272E471` and the `fe0275e472a201` encoding check updated.
  Rebuild needs an emulator check that om-emu's HLE sets `0xa272e470` (else gates stay closed in om-emu; if om-emu
  leaves it 0, the regression must poke it like the existing `write:0xa272e475` steps).
- Static refusals the builder can add: (a) any edit that rewrites stock compare chains / jump-table entries must
  declare the stock values it leaves untouched and the builder diffs the decoded control flow for those values
  (XPan AF chains currently change the stock miss path); (b) every Caduceus blob reached from a hook on a boot-time
  path (settings message `0x6033471f`, image pipeline) must be tagged `boot_path` and is refused unless its trigger
  predicate is covered by a gate-closed AND gate-open emulator matrix in P and ART boot; (c) refuse gates whose
  predicate is not the readiness mask.


## 3. 4K-lag note (for the other investigation)
All rc2 Caduceus code runs from the cached `0x6...` alias like stock Sec 6; `0x6122xxxx` is loaded by the same copy as
stock Sec 6 and nothing found maps it uncached (`analysis/guess`). Per-frame hooks that are new in rc2: the XPan
AF/metering stubs (`mt`, `ag1`, `ag2`, `sv`) and every core hook now passes through a gate (+3 insns, negligible).

## 5. Follow-up: is the copied-vs-ready window the rc2 cause? (`analysis/guess`, disassembly)

**Verdict: refuted as the rc2 cause; hardening still recommended.**

### 5.1 Cache maintenance and ordering in the loader
- `load_section` `0x600457f5` -> `prm_flash_op` `0x6005bc80` (mode 0x101 -> `fmem_read` `0x600c1dec` ->
  `flash_read_pages` `0x6002144e`, flash controller at `0x9880xxxx`). Destination is converted with `to_uncached`
  (`0x6...` -> `0xa...`), so the copy bypasses the D-cache. **No cache write-back or I-cache invalidate exists** in
  load_section, the fmem path, or `wait_section_loaded` (no CHCTR `0xc0000070` literal anywhere in `0x100`).
- Order per section n: copy (uncached) -> [n = 7: Sec 7 ctors `0x6018e04e`] -> COPIED `0xa272e474` |= bit n-1
  (`0x6004586f`) ... later, in the boot task, `wait(n)`: busmon narrow/disable, ctor list for n in {1,2,4,5,6}, then
  ready mask `0xa272e470` |= bit n-1 (`0x60045957`). Stock relies on the destination's cache lines never having been
  filled before the copy. That holds for `0x61225000..0x61227000` too: nothing references it before a gate opens (only
  Caduceus code, reached through gates after COPIED bit 8), so no stale line can exist. Same as every other section.
- Between the two points nothing writes `0x61225000..0x61227000`: no stock literal points into the Sec 6 extension
  (space_sources.md §1), constructors initialise `.data/.bss` at `0x62xxxxxx`, and no Caduceus code stores there (§1.4).
- Caveat (new, unproven either way): **`0x61222970..0x61227000` held no bytes in any camera-tested build** (v0.4.1 used
  `..0x61222970` and `0x61227000..`). rc2 is the first image to run code there. It is copied by the same single
  `fmem_read` as proven neighbours, so it is loaded; intactness at run time is untested. The §26 space probe checks
  only `0x6122c000..`; add a marker check of `0x61222970..0x61227000` to the probe to close this.

### 5.2 Why PASM and not ART?
Not explained by this window. The only rc2 code newly reachable while "copied but not ready" is the five core hooks,
`ml_e` and `rs_e` (release only). They call only head code (`prop_getter`) and Sec 2 code that the stock site itself
calls (Sec 2 code cannot run before wait(2) anyway), and the core acts only once heap P exists (SD loader, gated
identically in camera-good v0.4.1). The SD-loader gate, which does reach Sec 4 file-system code in this window, is
unchanged since v0.4.1. No PASM/ART-dependent wait for section readiness was found before live view: USRSTART2 waits
5, 6 (`0x601918f4`, `0x60191944`) and USRSTART5 waits 7, 8, 9 (`0x601919eb`, `0x60191a01`, `0x60191a17`) without any
mode test. So the leads in §2 (ml_e, XPan, v2 move) and the camera bisection in §3 stand.

### 5.3 Hardened gate specification (if adopted)
- Predicate: ready mask bit 8 (wait(9) finished: all constructors run, bus monitor disarmed):
  `btst 1,(0xa272e471)` = bytes **`fe 02 71 e4 72 a2 01`** (7 B, flags only, no register, no MDR), followed by the
  unchanged `beq 9f` / `jmp target` / stock path. Template and fallback code do not change.
- Always set: `wait(9)` is called unconditionally from USRSTART5 (`0x60191a17`) and `wait_section_ready(9)` is
  awaited unconditionally at `0x6018e990` before the boot-stage marker `0xa272e42c` = 12; no mode test on that path,
  so movie-, playback- and PASM/ART-boots all reach it (`analysis/guess`: the task start of USRSTART5 itself was not
  traced for the playback-button power-on path).
- `section_gate.py`: `COPIED_HI = 0xA272E475` -> `READY_HI = 0xA272E471`; the encoding check
  `fe0275e472a201` -> `fe0271e472a201`; docstring. Gate size is unchanged, so no pool layout moves.
  `test_section_gate.py`: expected gate bytes. Emulator harnesses that close the gate (`verify_section_gate_emu.mjs`,
  `verify_ir_swap_emu.mjs`, `verify_movie_log_emu.mjs`, `verify_rs_probe`, `test_em10iv_emu.mjs` §#114) poke
  `0xa272e475`; they must poke `0xa272e471` instead.
- om-emu: it models the ready word only partially ("S-BOOTSTAGE" sets bits per body; "S-STAGE9" sets bit 8 at the
  application start on some bodies, `refs/om-emu/emu/src/lab/camapp.mjs`). **Before adopting, read `0xa272e470` after
  an E140 om-emu boot**: if bit 8 is clear there, every gate stays shut in the emulator and the regression must poke
  `0xa272e471 = 01` after boot (camera unaffected).

## Camera status (2026-12-15, `camera-tested`)
Layout v2 with the safe gate placement (`v0.5.0-test-v2`) boots on camera with no loop, and so does the in-place movie Log (`v0.5.0-rc4`). Number of cold boots was not reported. See `test_logs/phase4_hardware.md` sections 29-30.
