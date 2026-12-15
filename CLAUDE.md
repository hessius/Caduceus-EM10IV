# Claude Code Instructions — Caduceus E-M10 IV

@AGENTS.md

## Coordinator & Subagent Workflow (Auto Mode, Context-Safe)

When acting as a coordinator managing subagents on auto:

1. **Delegate by phase and model tier** using `.claude/agents/`:
   - `fw-researcher` (**Opus**) — MN10300 RE, hook/ABI tracing, crash root cause.
   - `patch-implementer` (**Sonnet**) — scoped patch, script, and `om-emu` test work in a worktree.
   - `emu-screenshot-qa` (**Sonnet**) — `om-emu` screen captures + `.png` inspection (returns **text-only** findings).
   - `release-ops` (**Sonnet**) — `--release` builds, `git`/PRs, repo guard, `FACTS.md` / release notes.
2. **Keep the coordinator thin:**
   - Do **not** run raw `fw.py dis` chains, read `.png` screenshots, or dump verbose build/emulator logs in the coordinator session.
   - Require subagents to write durable state to files (`port/docs/`, `port/config/e140_atlas.json`, worktree commits) and return **≤20-line summaries**.
   - Put the round cap and its save points in every brief (`AGENTS.md`, "Save progress before the round cap"). If an agent is cut off, check its doc, commits and progress file, then resume it with `SendMessage`.
   - Give concurrent write subagents separate worktrees under `.worktrees/<topic>` (gitignored).
3. **Hard context ceiling:**
   - Project `.claude/settings.json` sets `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=55`.
   - Proactively `/compact` or hand off to a fresh coordinator session around **80k–120k tokens** (or after 3–4 completed subagent dispatches). Never let one session drift to 200k–350k tokens.

## Tool & Token Hygiene

- **Batch calls:** Invoke independent `Read`/`Grep`/`Glob` calls in parallel, and pack multiple firmware queries into one `python3 port/scripts/fw.py batch "..." "..."` command instead of serial 1-command turns.
- **Native file tools over Bash:** Use `Read`/`Grep`/`Glob` instead of Bash `cat`/`sed`/`grep`/`ls`.
- **Use the E140 atlas + upgraded `fw.py`:** Start RE with `fw.py sym`, `fw.py func`, `fw.py sid`, `fw.py space`, and annotated `fw.py dis` instead of ad-hoc `python3 -c` scripts or reading full `address_map.md`. Remember `~name [ep7-lead]` entries are unverified leads (`AGENTS.md` Rules 6–7); promote verified symbols via `fw.py sym --add`.
- **Keep large logs out of context:** Never read `port/docs/test_logs/binary_audit.md` (~739 KB) in full (`Grep` or `tail` only). Pipe verbose `build_em10iv.py` / `test_em10iv_emu.mjs` runs to `| tail -n 40` unless diagnosing a failure.
- **Isolate images:** Never `Read` `.png`/`.jpg` files in long main sessions — delegate visual checks to `emu-screenshot-qa`.
