# Agent Rules — Caduceus for the OM-D E-M10 Mark IV (`E140`, firmware v1.1, MN10300/AM33)

Start with `port/docs/FACTS.md` (verified addresses, free space, tools) and `port/config/e140_atlas.json`
via `python3 port/scripts/fw.py sym|func|dis|read|find|xref|sid|space|batch` — don't write ad-hoc decode
scripts. `fw.py dis`/`func` auto-annotate verified E140 symbols and tag unverified E-P7 signature transfers
as `~name [ep7-lead]` (leads only, never proof — Rules 6–7). Promote newly verified symbols with `fw.py sym --add`.

## Hard rules

1. **Never modify `refs/`** (read-only upstream repos). Never weaken the `.gitignore` guards for `refs/`, `firmware/`, `dist/`, `camera_test/`, `*.BIN`/`*.bin`/`*.zip`.
2. **Git:** never push to `main` or force-push. Work on feature branches. Never commit firmware binaries.
3. **Stock input is immutable.** `firmware/stock/OLY_E_140_1100_0000_0000.BIN`, 111,017,984 B, SHA-256 `73b42ea52db8d7cd59b4450e93175529438b0bce6baa793ce009d5bc73d212cd`. The builder refuses on mismatch; keep it that way.
4. **Never touch** the bootloader, flash-update routines, or early reset vectors. The `OK + Power` SD recovery path must stay 100% stock.
5. **Section tails only.** Injected code/data must lie inside proven loaded section tails (or the verified Sec 6 extension) — **never in inter-section gaps**. Gaps look writable in `om-emu` but the camera loader doesn't copy them → crash on hardware.
   **Section load order:** E140 copies sections in sequence, 1,2,3,4,5,6,7,8,9, while boot code already runs (`analysis/guess`, two independent disassembly passes: `port/docs/load_order_check.md`). The order 1,7,2,… in older docs is wrong. A hook must never reach code in a section copied after its site's section unless it goes through `port/scripts/section_gate.py`, **and the gate itself must sit in a section copied no later than the site's**: gates for Sec 2 sites go in the Sec 1 or Sec 2 tail, never Sec 7. In P/A/S/M, live view can start before Sec 7 is copied. om-emu cannot detect a violation.
6. **E140 addresses only.** Never copy raw addresses from E-P7 (`E142`), OM-3 (`E147`), E-M1 II (`E125`), OM-5 (`E144`) or any other body.
7. **A signature/shape match is a lead, not proof.** Confirm disassembly, xrefs, stack frame and clobbered registers on E140 before hooking. Verify any RAM workspace is untouched by write-probing in `om-emu`.
8. **SD loader must fail safe:** validate existence, magic, version, bounds, checksum; anything missing/corrupt → silent 100% stock behaviour.
9. **Label every claim** `camera-tested` (seen on a real E-M10 IV) / `emulator-only` / `analysis/guess`. Never present emulator or static results as camera results — static reading has repeatedly produced builds that failed on camera.

## MN10300 gotchas

- `call f,[regs],N` writes the return address at `(0,sp)` and **overwrites MDR**.
- Trampolines save/restore every clobbered register per the callee's frame size; preserve `d0` (return code) when resuming.
- `clr aN` assembles to an AM33-2 opcode (`f9 68 bb`) the stock code never uses and `om-emu` rejects — use `mov 0,aN`. The opcode audit refuses it.

## Build → installable output (no approval gate)

1. Change patches in `port/patches/<module>/`.
2. Run the emulator regression: `node port/scripts/test_em10iv_emu.mjs` (writes `port/docs/test_logs/phase3_regression.md`) plus the binary audit (`build_em10iv.py --package-all`).
3. If both pass, build the installable tree right away:
   `python3 port/scripts/build_em10iv.py --release <tag> --film-entry <entry> --fw-version <X.Y>`.
   No human gate, and no `--gate-b` (accepted but ignored). Finish sessions at an installable `dist/<tag>/`.
4. **`--fw-version` is only the label on Setup → Firmware** (X.Y). The camera installs any version over any other (`camera-tested` 2026-12-12: 0.1 flashed over 0.5). Use the release's own version (v0.3.x → `0.3`). `--package` ignores `--fw-version`, so camera builds always use `--release`.
5. The user flashes; you never claim a build works on camera until they report it.

## Where firmware files go (only these places)

| What | Location | Git |
|---|---|---|
| Stock input | `firmware/stock/` | ignored, read-only |
| Dev/emulator builds (`--module`, `--package-all`) | `firmware/builds/<target>/` | ignored, disposable — wipe freely |
| Recipe for **every** flashable build (releases *and* camera-test/diagnostic builds) | `port/releases/<tag>/edits.json` | **committed** |
| Flashable SD-card tree (`DCOLYMP/`, `EM10MOD/`, `restore/`, `SHA256SUMS.txt`) | `dist/<tag>/` | ignored |
| Zip for sharing (only when asked) | `dist/<tag>.zip` | ignored |

- Camera-test variants are tagged releases too, e.g. `v0.3.0-bootdiag`, `v0.3.1-test-grain`. Prune superseded RC/diagnostic recipes from `port/releases/` after the release ships (they remain in git history).
- **Nothing flashable** in `camera_test/` (local notes only), `archive/` (old source experiments), `tmp/` (caches: `tmp/fwcache/`), or the repo root.
- Delete `dist/<tag>/` trees that are superseded; the recipe can rebuild them byte-identically (`--from-edits port/releases/<tag>/edits.json --dist dist/<tag>`).
- Bump the tag rather than overwriting a committed recipe (`--force-release` only for an unreleased tag).

## Camera pre-flight (include in any flashing instructions)

Battery 100%. A separate, labelled restore SD card with `dist/<tag>/restore/E1409999.BIN` in `DCOLYMP/`. Never power off / open the battery door / pull the card while the LED is solid — wait for steady blinking. Delete `DCOLYMP/*.BIN` from the shooting card after flashing. Record results in `port/docs/test_logs/phase4_hardware.md`.

## Shared look format

`LOOKS.BIN` (and `BUNDLES.BIN`) stay byte-compatible with the Caduceus Control Panel (`refs/caduceus-ep7/webapp/`: `CONTROL_PANEL.md`, `LOOK_FORMAT_V4.md`). One panel, one format, one set of share codes (`pk1_`): E-M10 IV is a profile + export target, not a fork. Body differences go in the export translation; new look fields get proposed upstream.

## Save progress before the round cap

Subagents are cut off without warning at `maxTurns` (set per agent in `.claude/agents/`). Anything not in a file or a commit by then is lost.

- **Start early:** create the target doc (research) or make the first commit (implementation) within the first ~6 turns.
- **Save often:** update the doc at least every ~6 turns, including refuted ideas; commit after each finished step, on a feature branch.
- **Leave a handoff:** keep a current "Done / Next steps / commands" list that a fresh agent can continue from, in the doc or in a progress file named in the brief.
- **Stop in time:** start no new line of work in the last ~20% of the turns. Finish the doc or commit, then report, and say whether the work is complete or cut short.
- **Whoever dispatches** states the cap, the file or branch to save to, and these checkpoints in the brief. If an agent is cut off, read its saved state and resume it instead of starting over.

## Token & context hygiene

- **1 phase per session / subagent:** Keep RE, implementation, and release packaging in separate bounded sessions or subagents; compact or reset around 80k–120k tokens instead of running 200k+ marathon sessions.
- **Batch tool calls:** Run independent file reads/searches in parallel, and group firmware queries with `python3 port/scripts/fw.py batch "..." "..."` + `fw.py func ADDR` instead of serial 1-address turns.
- **Prefer native file tools over Bash** (`Read`/`Grep`/`Glob` instead of shell `cat`/`sed`/`grep`/`ls`), and pipe verbose build/emulator logs (`| tail -n 40`) unless debugging a failure.
- **Never full-read large logs or load screenshots into long sessions:** `port/docs/test_logs/binary_audit.md` is ~739 KB (`Grep`/`tail` only). Delegate `.png` emulator screenshot checks to a disposable subagent returning text-only findings.
- **Model tiering (where supported):** Use the strongest model (e.g. Opus) for MN10300 RE, hook ABI design, and crash root cause; use a faster/lighter model (e.g. Sonnet) for scoped implementation, emulator runs, `git`/PRs, and docs.

## Attribution

Keep `NOTICE` and the README line "Based on Caduceus for the Olympus PEN E-P7 by cakelesscoder (github.com/cakelesscoder/caduceus-ep7)". Upstreams: `cakelesscoder/caduceus-ep7`, `flatpanda/om-emu`, `emudojo/caduceus`, `androidfanman/caduceus-om3`, `tadejs/caduceus-om5`.
