# Caduceus `E140` (OM-D E-M10 Mark IV v1.1) Verified Address Map

> **Target Body:** Olympus OM-D E-M10 Mark IV (`E140`, model code `0x1400`, TruePic VIII / MN10300 AM33-2)  
> **Stock Firmware:** `firmware/stock/OLY_E_140_1100_0000_0000.BIN` (`111,017,984` bytes, v1.1)  
> **Stock SHA-256:** `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd` (matches `refs/om-emu/BLOBS.sha256` line 28)  
> **Main Code Component (`0x100`):** `base = 0x60020020`, `size = 26,214,336` bytes (`SHA-256 5f2bfb367a7d65278fae1338bb10181ca8de8ebbd9a83f9e89bec4db9ade1fa5`)

> **Verification Policy (`AGENTS.md` Rule 0 & Rule 12):**  
> - Zero addresses were copied blindly from `E142` or any other body; every `E140` address below was located independently and verified against `E140` v1.1 disassembly (`mn10300-elf-objdump -m am33-2`) and/or runtime execution in `refs/om-emu`.  
> - Status labels: **`camera-tested`** (verified on real `E140` body — see `port/docs/test_logs/phase4_hardware.md`), **`emulator-only`** (verified in `om-emu`), **`analysis/guess`** (static disassembly/analysis, not yet executed).

---

## 1. Master Address Mapping Table

| Component | E142 Addr (Ref) | E140 Addr (v1.1) | Match Method | Disassembly Verified (Y/N) | Risk Level | Status | Notes |
|---|---|---|---|---|---|---|---|
| `load_section` | `0x600457e7` | `0x600457f5` | `xmatch` + objdump + `om-emu` | **Y** | Critical | `emulator-only` | Copies flash section `d0` using `desc_table`, sets bit in `COPIED`; called in order `1,2,3,4,5,6,7,8,9` (corrected 2026-12-15). |
| `section_end` | `0x60045794` | `0x60045794` | `sectionLoader` + objdump | **Y** | Low | `emulator-only` | Section end switch (`0x60045794..0x600457f4`). |
| `desc_table` | `0x60027068` | `0x600269d8` | `sectionLoader` + objdump | **Y** | Critical | `emulator-only` | 12-byte `{dst, src, end}` descriptors (`port/docs/space_audit.md`). |
| `COPIED` (section bitmask) | `0xa272e420` | `0xa272e474` | objdump (`load_section` tail) | **Y** | Low | `emulator-only` | Bit `n-1` set when section `n` finish-copied (`sec3=0x04`, `sec6=0x20`). |
| `malloc` | `0x60022782` | `0x60022782` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | `d0` size → `a0` (`<=128` Pool 0, `<=2048` Pool 1, `<=16384` Pool 2). |
| `free` | `0x600227b4` | `0x600227b4` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Range checks Pool 0/1/2 bounds (`a0` ptr). |
| `malloc_unc_128` / `free_unc_128` | — | `0x60022804` / `0x60022823` | objdump (`0x60022770..2920`) | **Y** | Low | `analysis/guess` | Pool 3 (`<=128 B`, `0xa27f3500`, `0x64` × `0xc0` B). |
| Heap Pool Tables | `0x60026df4`/`e04`/`e34` | `0x60026764`/`6774`/`67a4` | objdump (`0x60022a61`) | **Y** | Med | `analysis/guess` | `base`: `[0xa1bce7c0, 0xa1f8d800, 0xa1dd8d40, 0xa27f3500]`; `count`: `[0xb2, 0x15, 0x2b, 0x64]`; `blk`: `[0xc0, 0x840, 0x4040, 0xc0]`. |
| `get_tid` | `0x600317ac` | `0x600317ac` | `xmatch` | **Y** | Low | `analysis/guess` | `a0 = &u16 out` → `d0 = 0` ok / `-25` not a task. |
| `prop_getter` | `0x6005e971` | `0x6005e96f` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | `(d0 key, d1 idx, a0 0)` → `d0` value (`Set/Get` setting storage). |
| `prop_setter` | — | `0x6005ea20` | objdump (next to `prop_getter`) | **Y** | Med | `emulator-only` | `(d0 key, d1 idx, a0 0, a1 val)` property writer (`ret [d2,d3,a2,a3],40`). Note: `0x6005e9ee` is `prop_read_bytes`. |
| `fopen` | `0x60634fbc` | `0x60634d6b` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | `a0 path, a1 mode -> a0 FILE*` (`ret [],4`). |
| `fclose` | `0x60634fc5` | `0x60634d74` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Msg `0x10002`, `a0 handle` (`ret [d2,a2,a3],16`). |
| `fwrite` | — | `0x60634df0` | objdump + string xref `"fwrite"` | **Y** | Low | `analysis/guess` | Msg `0x10003`, 77 callers; wraps `0x606454f0` (`ret [d2,d3,a2,a3],24`). |
| `fread` | `0x6063514b` | `0x60634efa` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Msg `0x10005`, `a0 buf, d0 size, d1 count, a1 handle` (`ret [d2,d3,a2,a3],24`). |
| `ftell` | `0x606351d9` | `0x60634f88` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Msg `0x10007`, `a0 handle -> d0 pos` (`ret [d2,a2,a3],16`). |
| `fseek` | `0x60635243` | `0x60634ff2` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Msg `0x10008`, `a0 handle, d0 off, d1 whence` (`ret [d2,a2,a3],16`). |
| `MOUNT_SET` | `0x6077d590` | `0x6077d277` | opcode `0xf000` + objdump | **Y** | Low | `analysis/guess` | Sets media status by type (`d0`: `4`, `8`, `1`, `32`). |
| `MEDIA_STATUS` (SD type 4) | `0x61fa8fd0` | `0x61fa9020` | objdump (`0x6077d28a`) | **Y** | Low | `analysis/guess` | Type 4 SD word (`0xf000 = MOUNT OK`). Sibling words: `0x61fa9008` (32), `0x61fa9010` (1), `0x61fa9018` (8). |
| `appevent_get` | `0x602c7f5a` | `0x602d6f9c` | `xmatch` + objdump | **Y** | Med | `analysis/guess` | HLS_EVENT message loop (`[d2,d3,a2,a3],88`). |
| `appevent_s1_hook_site` | `0x602c805f` | `0x602d70a1` | `xmatch` + objdump | **Y** | Med | `camera-tested` | `call 0x602d71ce,[d2,d3,a2,a3],36` (`cd 2d 01 f0 24`), inside `0x100/0x101` gate; resume `0x602d70a6` (used by `safety_step5_noop`). |
| `appevent_any` | `0x602c8064` *(join)* | `0x602d70a6` | objdump + `om-emu` | **Y** | Med | `emulator-only` | `mov (16,sp),d0; btst 0x02000000,d0` (`58 10 fc ec 00 00 00 02`, `8` B); join point for every `appevent_get` event, resume `0x602d70ae` (`beq 0x602d70c3`, used by `feature_sd_loader` boot auto-load). |
| `api_event_check_release_notice` | `0x602c818c` | `0x602d71ce` | objdump (`0x602d70a1` target) | **Y** | Low | `analysis/guess` | Original callee at `0x602d70a1` (`a0` = event ptr `(12,sp)`). |
| `OlyHfwEventManager` (RAM) | `0x622cbc14` | `0x622ca5d4` | objdump (`0x6076f7e8` / `0x6076f61a`) + `om-emu` | **Y** | Low | `emulator-only` | Guarded by `0x61fa7660`/`0x61fa7664`; ctor `0x6076f61a`. |
| `HLS_TID` (EventMgr `+172`) | `0x622cbcc0` | `0x622ca680` | objdump (`0x6076f951`) + `om-emu` | **Y** | Low | `emulator-only` | `u16` initialized to `-1`, observed `0x0092` post-boot in `om-emu`. |
| EventMgr `+174` padding slot (`p_handle_u16`) | `0x622cbcc2` | `0x622ca682` | objdump (`0x6076f61a`) + `om-emu` | **Y** | Low | `emulator-only` | 2B alignment gap between `+172` (`u16`) and `+176` (`u32`); stores `u16` handle to 256B Pool-1 heap state block `P` (`0xa1b00000 + (h << 7)`, `'E14P'`). |
| `.bss` static RAM scratch *(NOT used)* | — | `0x61fa7678..0x61fa76c0` | ROM xref scan (`0` refs) + `om-emu` | **Y** | Low | `emulator-only` | Note: `0x622caa00..0x622caa08` is **UNSAFE** (overlaps 556B singleton at `0x622ca8f8..0x622cab24` constructed by `0x60785d90`/`0x60785c97`). All Phase 3 state lives in heap block `P` via `0x622ca682`. |
| `rec_limit` | `0x60319139` | `0x603274b0` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | `1740s` imm `@ 0x603274ce` (`cc 06`), `7200s` imm `@ 0x603274d3` (`20 1c`). |
| `fw_viewer_builder` | `0x60df5285` | `0x60dedb93` | `xmatch` | **Y** | Low | `analysis/guess` | `Confirm_Based_Version_Viewer` (`Setup -> Firmware`). |
| `fw_viewer_draw` | `0x60d7f0a4` | `0x60d79475` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Body 2-ver `fw_text_setter` call `@ 0x60d79642` (7B `dd bc ea fc ff f0 18`, resume `0x60d79649`); 1-ver call `@ 0x60d7969e` (7B `dd 60 ea fc ff f0 18`, resume `0x60d796a5`). |
| `fw_text_setter` | `0x60d4c9df` | `0x60d480fe` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | GUI wchar text setter `(a0 = widget, a1 = wchar*, d0 = ...)`. |
| `Body` row label descriptor | — | `0x61142680` | UTF-16LE/ID scan + objdump | **Y** | Low | `analysis/guess` | `{u16 kind=4, u16 str_id=0x06bd, u32 ptr=0x6114267c}`; reversible Step 3/4 data candidate. |
| `validator_hash_init` | `0x602ba4cc` | `0x602c95ad` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Initializes hash index over **1,214** setting records (`0x604ceed4`). |
| `validator_lookup` / wrapper | `0x602ba523` | `0x602c9604` / `0x602c9215` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Looks up descriptor in `0x604ceed4` (`sid 111`, `617`, `618`, `383`, `384`, `449`, `450`, `692`, `889..891`, `908`, `927`). `1645..1707` absent. |
| `dev_stage_list` | `0x603b1466` | `0x603be3c2` | `xmatch` + objdump | **Y** | Med | `analysis/guess` | Runs dev stages: `0x603ba57e` (CCM) → `0x603bbdb6` → `0x603bb3ae` → `color_selector` → `tone_lut_build` → `0x603bdbc2` → `chroma_stage` → `gamma_stage`. |
| `dev_stage1_ccm` (3×3 CCM) | — | `0x603ba57e` | objdump (`dev_stage_list`) | **Y** | Med | `analysis/guess` | Selects/blends 18B (`9 × s16`) 3×3 color matrix (`0x603ba274` / `0x603ba4d3`), writes `output+0..17`. |
| `gamma_select` | `0x603ae354` | `0x603bb8fd` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | RGB gamma table selector called by `0x603bbdb6`. |
| `rgb_gamma_set` | `0x603ae7d3` | `0x603bbd7c` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Per-channel RGB gamma setter. |
| `gamma_stage` | `0x603ae80d` | `0x603bb28a` | objdump (`0x603be46b`) | **Y** | Low | `analysis/guess` | Final stage in `dev_stage_list` (`call 0x603bb28a,[d2,d3,a2,a3],52`). |
| `gamma_lut_upload` / `gamma_reg_writer` | `0x60346e37` / `0x60346eb4` | `0x60354c93` / `0x60354d10` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Hardware gamma LUT upload and register writer. |
| `isp_desc_write` | `0x6034667e` | `0x603544da` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Copies ISP descriptor blocks (64..188, 192..380, 384..556, 560..748) to HW struct. |
| `color_selector` | `0x603b0252` | `0x603bd2ab` | `xmatch` + objdump + `om-emu` | **Y** | Med | `emulator-only` | Dormant COLOR selector: `cmp 11,d1 @ 0x603bd31a` (`cc_sel` hook, 7B `a50bc936f8060c`); `cc_hl` hook `@ 0x603bd337` (6B `f8023cf8ec02`, resume `0x603bd33d`). |
| `color_selector_hook` | `0x603b02d9` | `0x603bd332` | `xmatch` + objdump + `om-emu` | **Y** | Med | `emulator-only` | `call 0x603bd0c1,[d2,d3,a2,a3],96` (`cd 8f fd f0 60`), resume `0x603bd337`. Driven via `cc_sel` (`0x603bd31a`) -> `color_builder` -> `cc_hl` (`0x603bd337`). |
| `color_builder` (12-sector HSL) | `0x603b0068` | `0x603bd0c1` | `xmatch` + objdump | **Y** | Med | `analysis/guess` | Loops over 12 hue sectors (`output+688`, stride 24 B: hue `+18`, sat `+20`, light `+22`). |
| `color_builder_general` / `_art` | `0x603afd26` / `0x603afb94` | `0x603bcd7f` / `0x603bcbed` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Standard / Art Filter color builders (`color_selector` `@ 0x603bd2d5`, `0x603bd38a`). |
| `color_table` (COLOR Hue/Sat base) | — | `0x6051bd74` | objdump (`0x603bd32c`) | **Y** | Low | `analysis/guess` | Passed in `a0` with `0x6051c944` before `color_selector_hook`. |
| `tone_select` | `0x603b039b` | `0x603bd3f4` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Selects base tone LUT by contrast setting. |
| `tone_lut_build` | `0x603b0a70` | `0x603bda3e` | objdump (`0x603be456`) | **Y** | Med | `analysis/guess` | Builds 256 × `u16` luminance tone LUT at `output+2608`/`2612`; calls `0x6035ddef` `@ 0x603bdb6e` (`dd 81 02 fa ff f0 10`). |
| `tone_ctrl_spline` / knots | — | `0x6035ddef` / `0x604eac82` | objdump (`0x6035ddef`) | **Y** | Low | `analysis/guess` | Applies Highlight/Shadow control (`input+64`); 5 x-knots `@ 0x604eac82`, 27-entry lut `@ 0x604eac4c`. |
| `chroma_stage` | `0x603b132a` | `0x603be286` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Writes Cb/Cr gains (`output+76` in `(12,a3)`). |
| `wb_gain_calc` | `0x603b5769` | `0x603c26ab` | `xmatch` + objdump + `om-emu` | **Y** | Med | `emulator-only` | White balance gain calculation (`[d2,d3,a2,a3],80`); `0x603c2862` (`9` B: `58 04 a0 09 c8 05 cc a1 03`) gates Color Creator 30-step WB table `0x6050ce04` (`wb_gain_cc_hook`: `cc_run=0x603c286b`, `cc_skip=0x603c2c09`). |
| `cap_mode_record` | `0x60555739` | `0x60552818` | `xmatch` + objdump | **Y** | Low | `analysis/guess` | Scans 45 × 48-byte capture mode records from `0x60559b00`. |
| `picmode_capture` (`0x9481`/`0x9d11`) | — | `0x602b8f5a` / `0x602b761d` | objdump (`0x6005e96f` callers) | **Y** | Med | `analysis/guess` | Reads prop `0x9481` (Pict Mode) & `0x9d11` (Custom base); `0x602b764d: cmp 11` → prop `0xf6b1`. |
| `Color Creator` controller (`0x13a9`) | — | `0x6116a324` | struct/vtable match + objdump | **Y** | Med | `analysis/guess` | 56B controller (`+04: 0x60e18a6c`, `+08: 0x60e18bdf`, `+0c: 0x60e18e22`, `+10: 0x60e18f5d`, `+14: 0x60e19144`, `+18..+2c: 0x60e1948a..0x60e1a023`). |
| `Color Creator` view (`0x13a9`) | — | `0x6116a84c` | struct match + hex dump | **Y** | Low | `analysis/guess` | Children `0x6116a73c`: `[0x0269, 0x026a]` (Color Hue, Vividness); siblings `0x0299` (`0x13ac`/`0x13ad`), `0x13ae` (`0x02f4`/`0x02f5`). |
| `effect_key_map` | — | `0x603570f3` | objdump + `om-emu` | **Y** | Med | `emulator-only` | Maps Picture Mode request key (`(0,a1)=hw_pm`); hook `art_effect_key_map @ 0x6035712a` (`6` B `f061a064c00c`) emits Natural `{0,0,2}` (`0x6035711f`) for active ART slots, else `0x60357130` (`stock_art`) / `0x6035713a` (`stock_non_art`). |
| `label_by_value` (Builder A) | — | `0x60deaeca` | objdump + `om-emu` | **Y** | Med | `emulator-only` | UI label builder from 12B `{val, kind, str_id, text}` tables (`0x6114e048`); hook `@ 0x60deaf1e` (`6` B `f063a001c826`, `ret=0x60deaf71`, `t1=0x60deaf48`, `next=0x60deaf24`). |
| `label_from_src` (Builder B) | — | `0x60deaf74` | objdump + `om-emu` | **Y** | Med | `emulator-only` | UI label builder from 8B `{kind, str_id, text}` structs; hook `@ 0x60deaf9b` (`6` B `f063a001c812`, `ret=0x60deafd4`, `t1=0x60deafb1`, `next=0x60deafa1`; `d3` not saved by callee frame `[d2,a2,a3],20`). |

---

## 2. Verified Hook Site ABIs, Register Clobber Rules & Target Section Tails

> **MN10300-AM33 Rule (`AGENTS.md` Rule 11):**  
> - `call target,[regs],N` writes return PC to `(0,sp)` and **overwrites `mdr`** — NEVER assume `mdr` survives across `call`.  
> - **NEVER emit `clr aN`** (`f9 68 bb` — rejected by `om-emu`); always use `mov 0,aN`.  
> - All injected code and static literals MUST reside strictly inside **proven loaded section tails** (`port/docs/space_audit.md`; **0 bytes** in inter-section gaps).

### 2.1 S1 SD Loader Hook (`appevent_s1_hook_site @ 0x602d70a1`)
- **Stock Context (`0x602d7087..0x602d70a6`):**
  ```asm
  602d7087: mov  (16,sp),d0
  602d7089: and  0xffff,d0
  602d708f: cmp  0x100,d0
  602d7093: beq  0x602d709d
  602d7095: cmp  0x101,d0
  602d709b: bne  0x602d70a6
  602d709d: mov  (12,sp),a0      ; a0 = event pointer
  602d70a1: call 0x602d71ce,[d2,d3,a2,a3],36   ; 5 bytes: cd 2d 01 f0 24
  602d70a6: mov  (16,sp),d0      ; resume point
  ```
- **Patch Strategy:** Replace `0x602d70a1` (5 B) with `jmp <sd_hook>` (`dc rel32` or `cc` / trampoline inside section tail reachable within `jmp`).  
  *(Wait: `jmp` 32-bit `dc <disp32>` is 5 bytes! Let's verify exact offset from `0x602d70a1` to target section tail: Section 3 tail `0x605b18c0` is `+0x2da81f` = fits cleanly in `jmp disp32` (`dc ...`, 5 bytes), OR Section 1 tail `0x60210078` is `-0xc7029`! Both are within signed 32-bit range `±2 GiB` and Section 3 (`bit 2`) is copied BEFORE Section 5/6 in boot order `1,7,2,3,4,5,6,8,9`!)*
- **ABI Contract for `sd_hook`:**
  1. Replay `call 0x602d71ce,[d2,d3,a2,a3],36` (`api_event_check_release_notice`) OR call `0x602d71ce` cleanly with `a0` preserved (`a0 = (12,sp)`).
  2. Gate execution on:
     - `COPIED` (`0xa272e474`): required section bits copied (e.g., target tail section bit + Section 4 / 6 for `fopen`/`fread` if running late).
     - `get_tid(&tmp) == 0 && tmp == *(u16*)0x622ca680` (`HLS_TID`): ensure we are on the `HLS_EVENT` task.
     - `*(u32*)0x61fa9020 == 0xf000` (`MEDIA_STATUS` for SD type 4 `MOUNT OK`).
     - State handle in `0x622ca682` (`OlyHfwEventManager + 174` padding) pointing to a 256B Pool-1 heap state block `P` (`0xa1b00000 + (h << 7)`, `'E14P'`).
  3. Preserve caller's `d2,d3,a2,a3`, stack pointer `(sp)` unchanged at `0x602d70a6`, and `jmp 0x602d70a6`.

### 2.2 Pipeline HSL, CCM & Tone Hooks (`color_selector` @ `0x603bd31a`/`0x603bd337` + `dev_stage_list` @ `0x603be46b`)
- **Stock Context (`0x603bd31a..0x603bd33d`):**
  ```asm
  603bd31a: cmp   11,d1                      ; cc_sel hook (7B: a5 0b c9 36 f8 06 0c)
  603bd31c: bne   0x603bd352
  603bd31e: mov   (12,a2),d1
  603bd321: add   1816,a3                    ; request+1816 = sat[12]
  ...
  603bd332: call  0x603bd0c1,[d2,d3,a2,a3],96 ; color_builder (12-sector HSL -> output+688)
  603bd337: mov   (60,a2),d0                 ; cc_hl hook (6B: f8 02 3c f8 ec 02, resume 0x603bd33d)
  603bd33a: btst  2,d0
  ```
- **Patch Strategy (`emulator-only`):**
  1. **Lock-free lookup (`prop_getter @ 0x6005e96f`):** Checks `prop(0x9481) == 9` (`sid 111 == 21` Color Creator) and `prop(0xe8f1) < n` (`sid 617` Hue look index) — never calls locking `SettingManager`.
  2. **`cc_sel` (`0x603bd31a`) + `cc_hl` (`0x603bd337`):** Unpacks canonical `LOOKS.BIN` saturation (`+38..+43` nibbles when `tone_flag==1 && +44==1`, else `+33..+44` raw `s8`) into `request+1816..1827`, routes Color Creator through stock `color_builder` (`0x603bd0c1`), then writes 12-sector Hue (`+0..11`) and Lightness (`+12..23`) into `output+688` via `hl_hue_lut` / `hl_light_lut` (`hl_perm`).
  3. **`fs_hook` / `fs_apply` (`0x603be46b`):** Runs v4 CCM (`N = L * M` packed by `0x603ba4d3`) and Tone LUT Blacks/Whites remap (`output+2608/2612`, LV idempotent) before `gamma_stage` (`0x603bb28a`). All code and LUTs reside in proven Section 1 tail (`0x60210090..<0x602107e0`).

### 2.3 Firmware Version String Hook (`fw_viewer_draw @ 0x60d79642` / `0x60d7969e`, Step 3 Safety Test)
- **Stock Bytes:**
  - Two-version Body call `@ 0x60d79642`: `dd bc ea fc ff f0 18` (`call 0x60d480fe,[d2,d3,a2,a3],24`, 7 bytes; resume `0x60d79649`).
  - Single-version Body call `@ 0x60d7969e`: `dd 60 ea fc ff f0 18` (`call 0x60d480fe,[d2,d3,a2,a3],24`, 7 bytes; resume `0x60d796a5`).
- **`om-emu` Note (`emulator-only`):** `Setup -> Firmware` renders `Body : 0.0` in `om-emu` because `S-CPU` / flash version stand-ins return `0.0`. Both hooking `0x60d79642`/`0x60d7969e` (replacing the string buffer passed to `fw_text_setter` `0x60d480fe`) and editing the `Body` descriptor (`0x61142680`) produce a visually verifiable result in `om-emu` and on real hardware (`Step 3` of the 5-step safety ladder).

### 2.4 Proven Section Tail Budget Summary (Reference `port/docs/space_audit.md`)
- Total proven loaded free tail capacity: **7,796 bytes (7.61 KiB)** across 8 sections (`0x60210078` 1,928 B, `0x6055b690` 368 B, `0x605b18c0` 1,856 B, `0x607477c0` 64 B, `0x60b8ee40` 448 B, `0x6121bd88` 632 B, `0x61378c68` 920 B, `0x6143a1d4` 1,580 B).
- **All 9 inter-section gaps (`7,080,832 B`) remain STRICTLY FORBIDDEN** (`AGENTS.md` Rule 3).

### 2.5 ART Filter UX Hooks (`effect_key_map @ 0x6035712a`, `is_lv_mono @ 0x6031968f`, Label Builders A/B `@ 0x60deaf1e` / `0x60deaf9b`)
- **31-Slot Variant-Aware Mapping (`0x6114d7cc`, `0x611ac884`, `0x61138f0c`, live `om-emu` Picture Mode walk):**
  - `sid 111`: `[8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 26, 27, 60, 63]`
  - `prop(0x9481)` (`hw_pm`): `100..109 -> art_idx 0..9`, `119..124 -> art_idx 10..15`
  - **ART Variation Property (`emulator-only`):** Lock-free `prop_getter(0x44c1, prop_idx, 0)` returns active `I`/`II`/`III` variation (`1..max_var`):
    - Pop Art `idx=1` (slots `0..1`), Soft Focus `slot 2`, Pale&Light `idx=4` (`3..4`), Light Tone `5`, Grainy Film `idx=2` (`6..7`), Pin Hole `idx=3` (`8..10`), Diorama `idx=9` (`11..12`), Cross Process `idx=5` (`13..14`), Gentle Sepia `15`, Dramatic Tone `idx=6` (`16..17`), Key Line `idx=7` (`18..19`), Watercolor `idx=8` (`20..21`), Vintage `idx=10` (`22..24`), Partial Color `idx=11` (`25..27`), Bleach Bypass `idx=12` (`28..29`), Instant Film `30`.
  - **UI `kind == 4` `str_id` Tables (31 entries each):**
    - ART Picker / SCP / Live Control (`0x6114d7cc`): `0x0a75..0x0a8d`, `0x0044`, `0x0041`, `0x003f`, `0x0d25`, `0x0d26`, `0x0d66`.
    - Shooting Menu 1 Picture Mode (`0x611ac884`): `0x0a98..0x0ab0`, `0x0a8f`, `0x04c9`, `0x0a92`, `0x0d28`, `0x0d29`, `0x0d67`.
  - **UI `kind == 3` Icon Badge Tables (`emulator-only`, 31 entries each):**
    - `50x38` (`0x6114cb18`): `0x110f..0x112a, 0x1c2a, 0x1c2c, 0x1cc2`
    - `64x48` (`0x6114d0f4`): `0x1130..0x114b, 0x1c27, 0x1c28, 0x1cca`
    - `44x32` (`0x6115f1f4`): `0x11bb..0x11d1, 0x11d3, 0x11d5, 0x11da, 0x11e0, 0x11e1, 0x1c56, 0x1c57, 0x1cbf`
- **Effect Key Bypass (`art_key_hook @ 0x6035712a`, 6 B `f0 61 a0 64 c0 0c`, `emulator-only`):**
  - Caller frame `[a2,a3],8`; preserves `d2,d3,a0,a1,a3,sp,mdr` (zero `call`s).
  - Resolves `(hw_pm, variant)` at `(4,a1)` via `art_slot_tbl` -> `slot 0..30`; active slot (`slot < n` in `P`) jumps to `0x6035711f` (`{0, 0, 2}` Natural key).
  - Unassigned ART (`slot >= n` or `LOOKS.BIN` absent) jumps to `0x60357130` (`stock_art`); non-ART (`hw_pm < 100`) jumps to `0x6035713a` (`stock_non_art`).
- **LV Monochrome Bypass (`lv_mono_hook @ 0x6031968f`, 5 B `14 a0 68 c8 10`, `emulator-only`):**
  - Leaf `retf [],0`; disables LV B&W flag `0x800000` when Grainy Film (`hw_pm=104`, slots `6..7`) or Dramatic Tone II (`hw_pm=109, d1=2`, slot `17`) maps to an active look (`slot < n`).
- **Look Name & Initials Rewrite (`hookA @ 0x60deaf1e`, `hookB @ 0x60deaf9b` in Section 9 tail `0x6143a1f0..0x6143a7e0`, `emulator-only`):**
  - Strict register discipline: uses `d0,d1,a0,a1` only (`label_from_src` frame `[d2,a2,a3],20` does not save `d3`).
  - Matches `kind == 4` against `picker_str_ids` / `menu_str_ids` -> rewrites inline UTF-16 look name (`kind = 5`, `<= 15` chars).
  - Matches `kind == 3` against `icon50_ids` / `icon64_ids` / `icon44_ids` -> clears `(2,a3)` and rewrites `kind = 5` 1–2 uppercase ASCII initials (e.g. `"PW"`, `"VP"`, `"CC"`, `"DS"`).
  - Missing/unassigned slots restore `(4,sp)->a0` and replay stock behavior.
  - Note: Test Pass 2b (`camera-tested`) confirmed Option B ART titles, look filters, `kind == 3` initials badges, and sharp Live View work on hardware; the bottom-row picker thumbnails come from OE component `0x102` (below) and are replaced by `feature_art_thumbnails` (`analysis/guess`; `om-emu` loads only `0x100` + `0x101`, verified statically via OE parse + Pillow round-trip decode in `verify_art_thumbnails.py`).

- **LV Super Control Panel Picture Mode tile (`feature_art_ux` 7b, `emulator-only`):**
  - Header (cursor on tile) fetches the 31-slot picker name (`0x0a75..`) through `osd_str_get`; `osd_str_resolve` now maps the picker (`0x0a75..`) and menu (`0x0a98..`) 31-slot IDs straight to the slot's LOOKS.BIN name.
  - Tile tag: builder `0x60df9494` looks the remapped Picture Mode value up in `0x61152ff8` ({u32 val, u32 str}, 67 entries) via `0x60deae96` and writes the 24 B record `{0x0b11, type 1, style}` at panel+2040. `scp_pm_tag_hook @ 0x60df955e` turns an assigned slot's tag into `{50x38 badge RID (0x110f+slot..), type 2}`.
  - Renderer ART branch (`0x60da503d`) always treats the record as text (`set_text` on widget 180); `scp_pm_show_hook @ 0x60da50c7` hides 180, moves icon widget 202 onto 180's rect (`set_rect`, vtable +44), binds the RID (`0x60e77623`) and shows it with the tile style (`0x60da65d3`); `osd_icon_hook` then draws the dark-pill badge. `scp_pm_rect_hook @ 0x60da4fe3` restores 202's stock rect (saved at P+240, flag P+248) whenever the record is not a badge.
  - Inline `@Axxx@` glyphs (e.g. `@A060@` = ART1 II icon) are font glyphs, not `osd_icon_draw` RIDs, so a string cannot carry the badge.

### 2.6 Component `0x102` (`RES_MODE_PIC`) ART Picker Thumbnails (`feature_art_thumbnails`)
- **Component Layout (`analysis/guess`, verified against stock `E140` v1.1):**
  - OE component `0x102` (`RES_MODE_PIC`): flash header base `0x468e0000`, decoded payload base `0x468e0020`, length `13,107,136` B (`0xc7ffc0`), outer OE checksum only (zero internal checksums). Bootloader/flash-directory loader `0x6015aaa1` reads `12,288` B directory (`0x0000..0x2fe0`, 16-byte `{u32 flash_addr, u32 alloc_size, 0, 0}` entries, `off = flash_addr - 0x468e0020`).
- **43-Entry 1-to-1 ART Sample Image Map (`analysis/guess`):**
  - `Wizard_Multirow_SampleImage_Viewer` (`0x611c0524`, 43 entries), `0x611b6448`, and `0x61198bb4` pass raw IDs through `table_A` (`0x60f8a1ac`, LCD/EVF) and `table_B` (`0x60f8a6f0`, HDMI `-73`) before rendering via `0x60d19c65` -> `0x6015b04d` (`res_read(3, ...)`).
  - Exact bijection onto the 43 `256×192` baseline `4:2:2` JPEGs in `0x102`: `dir[0x0148..0x016f]` (`40` entries, including `0x0175->0x014d`, `0x0183->0x015b`, `0x018f->0x0168`, `0x0190->0x0169` and Grainy I/II + Dramatic II sub-effect slots) + `dir[0x0258..0x025a]` (`3` entries: Bleach Bypass I/II, Instant Film).
- **Stock JPEG Header & In-Place Slot Patching (`analysis/guess`, statically verified via Pillow & OE round-trip):**
  - All 43 stock ART sample entries share an identical 589-byte marker layout (`SOI` + combined `FF DB (132 B)` + `SOF0 256×192 4:2:2` + combined `FF C4 (418 B)` + `SOS`, identical `[136:589]` across all 43 and identical `DQT [7:136]` across the first 42, with `dir[0x025a]` Instant Film carrying distinct `DQT` values) followed by scan + `FF D9` + `0x00` tail padding (`min alloc_size = 12,288 B` at `dir[0x014a]`).
  - `port/patches/feature_art_thumbnails/patch.py` renders 31 look-agnostic numbered slot tiles (`"1.1"`, `"1.2"`, `"2"`, `"3.1"`, `"3.2"`, `"4"`, ..., `"16"`) matching `ART 1`..`ART 16` via pure geometric vector strokes (no system font dependencies), encodes them with stock `q0`/`q1` tables into the exact 589-byte header format, and writes in-place into the 43 `0x102` slots with `0` directory bytes modified and `0` non-ART bytes modified.
  - `firmware/builds/mvp_art_filter/edits.json` stays `0x100`-only (`om-emu` compatible); `firmware/builds/mvp_art_filter/E140_mvp_art_filter.pkg.bin` packages `[0x100, 0x102]`, and `firmware/builds/restore/E140_stock_restore_100_102.pkg.bin` provides a matching `0x100 + 0x102` stock restore (alongside official `OLY_E_140_1100_0000_0000.BIN`).

---

### 2.7 Dynamic C3D Atlases #1/#2/#3 (`vgCreateImageDataDMP`) (`feature_art_atlas`)

- **Atlas Hook (`art_atlas_hook` @ `0x60c50d86` -> `0x6121c040`, `3,084 B` in extended Section 6):**
  - Hooks the sole `vgCreateImageDataDMP` call in `c3d_load_atlas` (`d0=0x401, d1=w, a0=buf_ptr, a1=h, a3=&desc{u16 id,w,h}`).
  - **Dispatch & Cold-Boot Behavior:**
    - Atlas `#1` (`id=1`, `512x256`, `rshift=14`, rect table `0x60f06c94`, `emulator-only`): repaints unfocused Film Sim sidebar icons `A1[1..31]` (`56x48`, white `2x` initials + silver `1x` slot + amber top bar) for assigned slots `< n_looks`; `0` writes when `LOOKS.BIN` absent (`A1[0]` and unassigned slots untouched).
    - Atlas `#2` (`id=2`, `512x512`, `rshift=14`, rect table `0x60f06d94`, `emulator-only`): repaints focused Film Sim sidebar icons `A2[21..51]` (`56x48`, lime border & initials) for assigned slots + sidebar/option icons `A2[0..4, 52..56, 73..75]` (Grain `LOOK/OFF/LOW/HI/MED`), `A2[10..14, 62..66]` (Halation), and `A2[15..19, 67..71]` (Halo Color + swatch bars); `0` writes when `LOOKS.BIN` absent (`A2[20]` Exp Comp and stock sprites untouched).
    - Atlas `#3` (`id=3`, `1024x512`, `rshift=15`, rect table `0x60f06ff4`): repaints `A3[37..79]` (`camera-tested` initials/numbered fallback) and (`emulator-only` when `LOOKS.BIN` loaded) horizontal option tiles `A3[0..1, 17..21]` (Grain, `val` order `[0,1,2,4,3]` -> `A3[0]=HIGH`, `A3[1]=MED`), `A3[7..11, 27..31]` (Halation), and `A3[12..16, 32..36]` (Halo Color `LOOK/RED/AMBER/WARM/BLUE` + swatches). Cold boot keeps `A3[0..36]` stock and paints `A3[37..79]` numbered.

### 2.8 ART Left-Hand Sidebar & Picture Mode Submenu Pickers (`feature_art_ux`)
- **ART Left-Hand Sidebar (`0x13c3` `Art_Select_Menu_Actuator` / `Art_Select_Menu_Viewer`):**
  - Stock `tbl1` (`0x60fbb644`) & `tbl2` (`0x60fbcf14`) remain **100% stock untouched**; all sidebar overrides gate dynamically on `ux_has_looks()`.
  - Row count check at `0x60de29ae` inside `0x60de2941` (`camera-tested` for the 3/5-row paths): hooked to `ux_art_sb_rows`, returning `9` rows (`0x60de29c6` via custom path) for all ART filters when `LOOKS.BIN` is active while preserving stock `5` rows (`0x60de29b8`, Grainy Film) and `3` rows (`0x60de29b4`) when `LOOKS.BIN` is absent and preserving Art Bracketing (`sid 280 == 3`) clamp to `2` rows (`0x60de29c8`).
  - Sidebar row SID hooks inside `0x60d5e849` (`emulator-only`): Row 2 (`0x60d5e89b` -> `ux_art_sb_row2`, `sid 461` Grain), Row 3 (`0x60d5e923` -> `ux_art_sb_row3`, `sid 463` Halation), and Row 4 (`0x60d5e996` -> `ux_art_sb_row4`, `sid 889` Halo Color -> `prop(0xdd71, 2, 0)`), jumping to `0x60d5ea26` when `LOOKS.BIN` is active and calling `settings_mgr` (`0x607f2719`) -> stock resume (`0x60d5e8a2` / `0x60d5e92a` / `0x60d5e99d`) otherwise. (The ART sidebar stays at 5 rows — `Art_Select_Menu_Viewer` is a fixed 5-row layout.)
  - Sidebar vertical icon SID hooks (`0x60d5a4a5` -> `ux_art_sb_icon2`, `0x60d5a518` -> `ux_art_sb_icon3`, `0x60d5a593` -> `ux_art_sb_icon4`, `emulator-only`): test `ux_has_looks()` before `settings_mgr` (`0x607f2719`), preserving `a2`/`a3`/`d2` and dynamically supplying `461 / 463 / 889` (or stock `(4/8/12, a2)` when `LOOKS.BIN` absent). Split rows 5..8 leave icons stock (no dedicated icon hook).
  - Sidebar bottom option-label descriptor hook (`0x60d59d99` -> `ux_art_sb_lbls` before `0x60d59ea5` viewer init, `emulator-only`): rewrites `Art_Select_Menu_Viewer` `(1828..1852, d2)` descriptors from stock Add Effect / Filter / Color to extended Section 6 descriptors (`Grain: Look..High`, `Halation: Look..High`, `Color: Look..Blue`, `Look/Off + 12 hues` x2, `Look/Off/Low/Med/High` x2) when `LOOKS.BIN` is active; leaves stock untouched otherwise.
  - Sidebar horizontal item value tables (`0x611b5138` `sid 461`, `0x611b5150` `sid 463`): `vals` pointer fields at `0x611b514c` / `0x611b5164` redirected to `0x6121f000..` tables mapping values `0..4` to `Grain: Look..High` (`0x0afc..0x0b00`) and `Halation: Look..High` (`0x0b01..0x0b05`).
- **Global OSD Custom String IDs (`0x7f00..0x7f05` + `0x7f10..0x7f24` in `osd_str_hook`, `emulator-only`):**
  - Resolved before stock `E140_P_GET` / `LANG_BANK_GET`: `0x7f00 -> "Halo Color"`, `0x7f01..0x7f05 -> "Color: Look / Red / Amber / Warm / Blue"`; `0x7f10..0x7f14 -> "Look / Off / Low / Med / High"`, `0x7f15..0x7f20 -> 12 split hues (Yellow..Yellow-green)`, `0x7f21..0x7f24 -> "Shadow Tint" / "Shadow Amount" / "Highlight Tint" / "Highlight Amount"`, `0x7f25..0x7f28 -> "Glow" / "Bloom" / "Bloom+" / "Clarity"` (#113).
- **Menu -> Picture Mode -> `right` ART Submenu Layers 1–4 (`emulator-only`):**
   - **CRITICAL — popup page -> fixed sid table (firmware submenu value readout):** the ART submenu shows a row's *current value* from the sid the firmware FIXED to that row's popup page — it ignores the sid in the action/item list. So every split slider MUST use its page's fixed sid, or its value won't display (this bit `page 406` for four builds). Stock mapping (from the stock action table `0x611326e0` + camera tests):

     | page | fixed sid | used for |
     |------|-----------|----------|
     | 405  | 461       | Grain |
     | 406  | 887       | **Shadow Tint** |
     | 407  | 462       | **Shadow Amount** |
     | 408  | 888       | **Highlight Tint** |
     | 409  | 463       | Halation |
     | 410  | 889       | Halo Color |
     | 411  | 464       | **Highlight Amount** |
     | 412  | 890       | **Glow** (Bloom / Clarity, #113) |

  - Filters out 31 unused stock `Add Effects` SIDs (`370..380, 467, 662, 664, 873..886, 1455, 1456, 1461`) plus old filter/color SIDs (`FILTER_SIDS`), keeping stock Variation (`I/II/III`) items and appending 7 rows: `Grain` (`sid 461`, `0x02490004`, `page 405`), `Halation` (`sid 463`, `0x024a0004`, `page 409`), `Halo Color` (`sid 889`, `0x7f000004`, `page 410`), and the four split-tone sliders `Shadow Tint` (`sid 887`, `page 406`, DSE `0xdd61` idx2), `Shadow Amount` (`sid 462`, `page 407`, DSE `0xdd61` idx1), `Highlight Tint` (`sid 888`, `page 408`, DSE `0xdd61` idx3), `Highlight Amount` (`sid 464`, `page 411`, DSE `0xdd71` idx1). All four are free 5-value "slider" sids (standard setter). #113 appends an 8th row, `Glow` (`sid 890`, `0x7f250004`, `page 412`, DSE `0xdd71` idx3 → `0x6250c8e3`; `Look / Off / Bloom / Bloom+ / Clarity`). The build fails if any page would exceed 12 items (max today: kept + 8).
  - **Layer 1 (Menu Descriptors):** `Table A` (`0x611a4e34`, empty str `0x611994c4`) & `Table B` (`0x611b1acc`, empty str `0x611a6084`), 43 ART pages (`indices 1..41, 46, 47`).
  - **Layer 2 (Runtime Visibility `u16 sid[]`):** `0x61136df4` (`12 x 32 B` multi-variation, read by `0x60ddc232`), `0x61137314` (`16 x 12 B` base), `0x61137764` (`27 x 12 B` variation, read by `0x60ddc3ca`).
  - **Layer 3 (Right-Key Action Dispatch):** `0x611326e0` (`43 x 36 B`), appending `[1, 461, 0, 8, 405, 0]`, `[1, 463, 0, 8, 409, 0]`, `[1, 889, 0, 8, 410, 0]`, `[1, 462/887/888/464, 0, 8, 406/407/408/411, 0]` and `[1, 890, 0, 8, 412, 0]` (Glow, #113) for all 43 ART pages.
  - **Layer 4 (Value Picker Popup Descriptors):** `0x611bd5b4` (`page 405 / id 0x69` Grain), `0x611bd614` (`page 409 / id 0x6d` Halation), `0x611bd62c` (`page 410 / id 0x6e` Halo Color — `+4` header patched to `0x7f000004`), plus the four split pickers `0x611bd5cc/0x611bd5e4/0x611bd5fc/0x611bd644` (`pages 406/407/408/411`, repurposed dropped Add-Effect pages) with their `+4` headers patched to `0x7f21..0x7f24`, and the Glow picker `0x611bd65c` (`page 412 / id 0x70`, `+4` header → `0x7f250004`, `+12` values → `Look/Off/Bloom/Bloom+/Clarity`, blank help); `Monochrome` descriptors (`0x611bd584`, `0x611bd59c`) remain 100% stock untouched.
- **Global OSD Icon Draw Hook (`osd_icon_hook` @ `0x60d05896`, `camera-tested` build `40a0157e…`, 2026-12-08):**
  - Replaces stock ART icons with dynamic Film Sim look badges (filled rectangles through the canvas' device table +92 since v0.5.3, `emulator-only`; before that a `fmt=10` PackBits bitmap; palette `{0x00, 0x04 white, 0x05 gray, 0x0d orange, 0x10 black}`). Displaced 7 B (`mov a0,a3; mov d1,d2; mov d0,d3; cmp 0,a1; bne`), resumes stock at `0x60d058a0`; stock inner blit `0x60d05939`; icon table pointer read from `0x61fc0e58`.
  - **Live View ART touch button** (`0x04a4..` base `54x54`, `style 1`): white rounded badge, orange `1.1` slot tag, black look initials (`KC`).
  - **Quick Menu / Live Control / SCP pills** (`31-slot` RIDs `0x110f..`, `0x1130..`, `0x1156..` (`0x117a` at slot 13), `0x11bb..`; `16-slot` base RIDs `0x00a3..` `50x38`, `0x00a4..` `64x48`, `0x11d2..` `44x32`, `style 0`): dark pill, gray border, orange tag, white initials.
  - **1.1 vs 1.2 telling-apart:** 31-slot RIDs map directly to a slot; base RIDs call `prop_getter(0x44c1, idx, 0)` at draw time to pick the active variation (slot = `base_slot + var - 1`). Missing `LOOKS.BIN`, unassigned slots, and non-ART RIDs fall back 100% to the stock `fmt=14` icon.

### 2.9 Per-look Base Curve + Split Tone (`feature_gamma`, `emulator-only`)
- **Hook:** `0x603bbdd0` (`call gamma_select,[d2,d3,a2,a3],28` → 5-B `jmp gm_hook`), code at `0x61228000` in extended Section 6; resumes stock at `0x603bbdd5`. Merges and replaces `feature_base_curve` in `caduceus_both_full_ux`.
- **Base curve (v4 `ext[0]` 1..7):** when the stock selector returns R=G=B, points all three R/G/B gamma slots (`caller (68/72/76,sp)`) at the mapped stock curve (`standard/auto/pale/light/pop/flat/log`, table `0x604ef1a8` + 512 B/curve).
- **Split tone (v4 `ext[7]` shadows / `ext[8]` highlights, OM-3 st_run formula):** copies the (possibly base-curve-selected) 256×u16 gamma curve into the Sec-6 headroom (`0x61227010/0x61227210/0x61227410`), bends R/G/B, and re-points the slots; rebuilt only when the source pointer or split word changes (`header @ 0x61227000`).
- **On-camera override:** `prop_getter` reads `0xdd62` (Shadow Tint: Look/Off/12 hues), `0x6005e96f` call with `d0=0xdd62`, `d1=2`), `0xdd63` (Shadow Amount: Look/Off/Low/Med/High), `0xdd72`/`0xdd73` (Highlight Tint/Amount), overriding the look's split; Look+Look uses the look's bytes, Off disables.

### 2.10 Bloom / Clarity "Glow" + live-view Bloom (#113, `feature_halation` + `feature_art_ux`)
- **Phase 1 (LOOKS.BIN) predates #113:** `feature_halation` (#99) already consumes `+28 effect_id` (1 Bloom, 2 Halation, 3 Clarity), `+29 effect_strength` (1..5) and `+47 bloom_tint` (0..4); Bloom/Clarity stills `camera-tested` 2026-12-07 (`125f900b…`). Ranges outside these → neutral 1024 / stock.
- **Two channels (`art_ux.s`):** `ux_glow_read` (sid 890 or the look's effect 1/3) sets the Soft Focus combiner weight (`ux_hl_weight`); `ux_halo_read` (sid 463 or the look's effect 2 / tinted Bloom) sets the CPU halo stage (`ux_hl_stage`). Both on → SF weight from Glow + CPU halo from Halation (stack). Halo Color (sid 889) tints either.
- **Live view (`hl_wl_lv`, ART-UX builds only):** job type exactly `0x0030` + LOOKS.BIN look + Glow → Bloom (`ux_glow_lv`) → `job+16 |= 0x80`, jump to the ART builder (`0x60362482`); emulator shows entries `0x6036517d, 0x60364af9, 0x6036b00d (LV SF), 0x60363e18` for class 8 (stock: `0x60376a56, 0x60376a6f, 0x60376acf, 0x60363e18`). C12 gets base `W[s]`. Clarity (C12 neutral), Halation (CPU, still route only) and grain (no handoff) never run in LV. `0x0031`/`0x0130`/`0x40` stay stock; `0x32..0x3f` keep the stock-mirroring still treatment. Build switch `features.lv_bloom` (default on).

---
## 3. Formal Prop Mapping Verification Table

> **Verification Policy (`AGENTS.md` Rule 12):** Every prop mapping below was empirically verified against `E140` v1.1 stock firmware via `om-emu` runtime execution and/or camera test. The table documents the `prop_getter` key, DSE storage index, value encoding, and verification status.

| Logical Name | Prop Key | DSE Index | Value Encoding | Meaning | Used By | Verification Status | Notes |
|---|---|---|---|---|---|---|---|
| `PROP_ART_VAR` | `0x44C1` | 0..12 | `0=Look`, `1..max_var` = variation I/II/III | Active ART variation per slot | `art_ux.s` icon draw, `patch.py` Layer 3/4 | `camera-tested` | Lock-free read; `prop_idx` from `art_slot_tbl[slot][2]` |
| `PROP_GRAIN` | `0xDD61` | 0 | `0=Look`, `1=Off`, `2=Low`, `3=Med`, `4=High` | Grain level | `art_ux.s` `ux_grain_level`, sidebar row 2 (`sid 461`) | `camera-tested` | Sid 461 is 5-value "slider" type (`w4=0x0100`) |
| `PROP_HALATION` | `0xDD71` | 0 | `0=Look`, `1=Off`, `2=Low`, `3=Med`, `4=High` | Halation level (CPU halo channel) | `art_ux.s` `ux_halo_read`, sidebar row 3 (`sid 463`) | `camera-tested` | Sid 463 is 5-value "slider" type. Since #113 `Off` drops only the halo, not a look's Bloom/Clarity |
| `PROP_HAL_COLOR` | `0xDD71` | 2 | `0=Look`, `1=Red`, `2=Amber`, `3=Warm`, `4=Blue` | Halo Color tint | `art_ux.s` `ux_hl_read`, sidebar row 4 (`sid 889`) | `camera-tested` | Sid 889 is 5-value "slider" type |
| `PROP_SH_TINT` | `0xDD61` | 2 | `0=Look`, `1=Off`, `2..13=preset hue` | Shadow Tint (split tone) | `gamma.s` `split_resolve_axis`, ART submenu (`sid 887`) | `camera-tested` | **Must use sid 887** (page 406 fixed sid) for value readout |
| `PROP_SH_AMT` | `0xDD61` | 1 | `0=Look`, `1=Off`, `2=Low`, `3=Med`, `4=High` | Shadow Amount (split tone) | `gamma.s` `split_resolve_axis`, ART submenu (`sid 462`) | `camera-tested` | **Must use sid 462** (page 407 fixed sid) for value readout |
| `PROP_HL_TINT` | `0xDD61` | 3 | `0=Look`, `1=Off`, `2..13=preset hue` | Highlight Tint (split tone) | `gamma.s` `split_resolve_axis`, ART submenu (`sid 888`) | `camera-tested` | **Must use sid 888** (page 408 fixed sid) for value readout |
| `PROP_HL_AMT` | `0xDD71` | 1 | `0=Look`, `1=Off`, `2=Low`, `3=Med`, `4=High` | Highlight Amount (split tone) | `gamma.s` `split_resolve_axis`, ART submenu (`sid 464`) | `camera-tested` | **Must use sid 464** (page 411 fixed sid) for value readout |
| `PROP_GLOW` | `0xDD71` | 3 | `0=Look`, `1=Off`, `2=Bloom` (s2, w 881), `3=Bloom+` (s4, w 748), `4=Clarity` (s3, C11 w 1260) | Bloom / Clarity (Soft Focus weight channel, #113) | `art_ux.s` `ux_glow_read`, ART submenu (`sid 890`) | `emulator-only` | **Must use sid 890** (page 412 fixed sid); stacks with `PROP_HALATION` |

> **Critical Note:** The split tone sliders (Shadow Tint, Shadow Amount, Highlight Tint, Highlight Amount) **must** use the sid their popup page is fixed to by the firmware's submenu value readout (see Section 4 below). Using any other sid will result in the slider value not displaying correctly in the ART submenu, even if the prop getter/setter works correctly for the underlying value.

---

## 4. Popup Page → Fixed SID Mapping Specification (Firmware Submenu Value Readout)

> **Source:** Empirically verified on `E140` v1.1 stock firmware via `om-emu` runtime execution and camera test. This is the **authoritative specification** for ART submenu value readout — the firmware reads the value from the **fixed sid** for each popup page, NOT from the sid in the action/item list.

| Popup Page | Page ID (hex) | Fixed SID | SID Type | Used For | Verification Status | Notes |
|---|---|---|---|---|---|---|
| 405 | `0x0195` | 461 | 5-value slider (`w4=0x0100`) | Grain | `camera-tested` | Stock Grain page |
| 406 | `0x0196` | **887** | 5-value slider (`w4=0x0100`) | **Shadow Tint** | `camera-tested` | Repurposed from dropped Add-Effect page |
| 407 | `0x0197` | **462** | 5-value slider (`w4=0x0100`) | **Shadow Amount** | `camera-tested` | Repurposed from dropped Add-Effect page |
| 408 | `0x0198` | **888** | 5-value slider (`w4=0x0100`) | **Highlight Tint** | `camera-tested` | Repurposed from dropped Add-Effect page |
| 409 | `0x0199` | 463 | 5-value slider (`w4=0x0100`) | Halation | `camera-tested` | Stock Halation page |
| 410 | `0x019A` | 889 | 5-value slider (`w4=0x0100`) | Halo Color | `camera-tested` | Stock Halo Color page |
| 411 | `0x019B` | **464** | 5-value slider (`w4=0x0100`) | **Highlight Amount** | `camera-tested` | Repurposed from dropped Add-Effect page |
| 412 | `0x019C` | 890 | 5-value slider (`w4=0x0100`) | **Glow** (#113) | `analysis/guess` (stock action `[1,890,0,8,412,0]` @ `0x61131444`/`0x611317ec`, same pattern as 406/408/410; `emulator-only` picker) | Earlier "sid 890 dead" (2026-12-09) was sid 890 on page 407, i.e. the fixed-sid rule |

> **Design Rule:** Every split tone slider **must** be assigned the sid corresponding to its popup page in the table above. The action/item list sid is ignored for value display; the firmware reads from the fixed sid. This was the root cause of the "crossed readout" bug where Shadow Tint (page 406) showed Shadow Amount's value (page 407's sid 462) and vice versa — fixed by assigning each slider its page's fixed sid.

---

## 5. Section 6 Extended Address Layout

> **Note:** Extended Section 6 (`0x6121c000..0x6122c000`, 64 KiB) is used by Caduceus for code and data. All addresses are `emulator-only` verified; `camera-tested` for the subset exercised in Phase 4.

| Range | Size | Used By | Description |
|---|---|---|---|
| `0x6121d000..0x6121f000` | 8 KiB | `feature_art_ux` | OSD GetString hook, ART sidebar helpers, icon draw hook |
| `0x6121f000..0x61227000` | 32 KiB | `feature_art_ux` | ART submenu item/value/popup tables (Layer 1–4 data) |
| `0x61227000..0x61227600` | 1.5 KiB | `feature_gamma` | Split tone RAM headroom: header + 3×256×u16 bent curves |
| `0x61228000..0x61229000` | 4 KiB | `feature_gamma` | Gamma hook code (`gm_hook`, `split_resolve_axis`, etc.) |

---
