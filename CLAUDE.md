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

General hygiene (batching, native tools, big-file rules, model tiering) lives in `AGENTS.md` "Token & context hygiene". Claude-specific additions:

- **E140 atlas:** start RE with `fw.py sym|func|sid|space` and annotated `fw.py dis`, not ad-hoc `python3 -c` or the full `address_map.md`. `~name [ep7-lead]` entries are unverified leads (Rules 6–7); promote verified symbols via `fw.py sym --add`.
- **Read-denied files:** `.claude/settings.json` blocks `Read` on the huge logs/JSON. Use `Grep` (or Bash `tail`/`grep`/`jq`) with a narrow pattern.
- **Isolate images:** never `Read` `.png`/`.jpg` in long sessions; delegate to `emu-screenshot-qa`.
