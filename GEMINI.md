# Antigravity (AGY) Rules — Caduceus E-M10 IV

Core firmware safety, build, and `fw.py` / `e140_atlas.json` rules live in `AGENTS.md` (loaded automatically). This file adds AGY-specific context and subagent discipline.

## Coordinator & Subagent Discipline

Activate `.agents/skills/e140-coordinator/SKILL.md` whenever orchestrating multi-step or multi-agent work on this repo.

1. **Keep the primary session thin:** Delegate heavy MN10300 RE, scoped implementation, emulator UI screenshot inspection, and release packaging to bounded subagents (`define_subagent` / `invoke_subagent`) with fresh contexts. Subagents write durable outputs to files (`port/docs/`, `port/config/e140_atlas.json`, commits) and return **≤20-line summaries** — never raw disassemblies or verbose logs.
2. **Model tiering on `invoke_subagent`:**
   - Hard MN10300 RE, hook ABI design, crash root cause → `Model="inherit"` or `"pro"` (`fw-researcher`).
   - Scoped patch/script/test edits, `om-emu` runs, `.png` screenshot QA, `git`/PR/release ops → `Model="flash"` (or `delegate-fcc` when executing Superpowers plans per user global rule).
3. **Workspace isolation:** Give concurrent writing subagents `Workspace="share"` (or separate git worktrees under `.worktrees/<topic>`). Read-only researchers and QA keep `Workspace="inherit"`.
4. **Hard context ceiling:** Run `/compact` or start a fresh session around **80k–120k tokens** (or after 3–4 completed subagent dispatches). Never nurse a single AGY session past ~150k–200k tokens.

## AGY Tool & Token Hygiene

- **Batch everything:** Use `agy-fast` (`batch_search`, `apply_edits`, `run_checks`) and parallel ranged `read_file` instead of serial shell loops; pack firmware queries into `python3 port/scripts/fw.py batch "..." "..."` + `fw.py func ADDR`.
- **Use the E140 atlas first:** Start RE with `fw.py sym|func|sid|space` + `port/config/e140_atlas.json` before reading `address_map.md` or writing ad-hoc Python. Treat `~name [ep7-lead]` as an unverified lead (`AGENTS.md` Rules 6–7); promote verified symbols with `fw.py sym --add`.
- **Protect prompt cache & context:** Never full-read `port/docs/test_logs/binary_audit.md` (~1.26 MB; `batch_search` / tail only). Never read `.png` emulator screenshots inside long sessions — delegate visual QA to a disposable `flash` subagent returning **text-only** findings.
- **Pipe noisy shell output:** Append `| tail -n 40` to `build_em10iv.py` and `test_em10iv_emu.mjs` runs unless investigating a failure.
