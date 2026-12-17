---
name: e140-coordinator
description: >-
  Coordinator and subagent runbook for Caduceus-EM10IV in Antigravity (AGY).
  Use when orchestrating multi-step firmware RE, patch implementation, om-emu
  UI screenshot QA, or release packaging across subagents while keeping context
  and token usage tight.
---

# Caduceus E-M10 IV — AGY Coordinator Runbook

Mirror of `.claude/agents/` for Antigravity (`define_subagent` / `invoke_subagent`).
Keep the coordinator thin, isolate heavy phases in fresh subagent contexts, and
tier models by task difficulty.

## 1. Standard Subagent Roles

Define once per session with `define_subagent` (or invoke `self` with a scoped prompt):

| Role | `Model` | `EnableWriteTools` | `Workspace` | Scope & Handback Limit |
|---|---|---|---|---|
| `fw-researcher` | `inherit` / `pro` | `true` (docs + atlas only) | `inherit` | MN10300 RE via `fw.py sym\|func\|batch\|sid\|space`. Writes `port/docs/<topic>.md`, promotes verified symbols via `fw.py sym --add`. Returns **≤20 lines** (verified addrs, hook ABI/clobbers/section, status labels, doc path). Never edits `port/patches/` or `refs/`. |
| `patch-implementer` | `flash` | `true` | `share` (if parallel) | Implements scoped patch/script/tests from verified doc/atlas. Runs targeted `verify_*.mjs`, then `test_em10iv_emu.mjs` + `--package-all` (`\| tail -n 40`). Escalates to `fw-researcher` on unverified addresses or crashes. Returns **≤15 lines**. |
| `emu-screenshot-qa` | `flash` | `true` (run capture + read PNG) | `inherit` | Runs `om-emu` UI capture, inspects `.png` files in isolation, returns **text-only** pass/fail + layout findings (≤15 lines) so images never enter the coordinator context. |
| `release-ops` | `flash` | `true` | `inherit` | Runs `build_em10iv.py --release <tag> --film-entry <entry> --fw-version <X.Y>`, `check_repo_guard.py`, `git`/PRs, `FACTS.md`/`RELEASE_NOTES.md`. Returns **≤15 lines** + camera pre-flight. |

*(When executing a Superpowers plan, follow your global `delegate-fcc` rule for routine implementation/reviews.)*

## 2. Coordinator Protocol

1. **One phase per dispatch:** Research → handoff doc → Implement + emu test → Screenshot QA (if UI) → Release ops.
2. **Never pull raw disassembly, verbose logs, or `.png` images into the coordinator:** Check `git diff --stat` and targeted file slices instead.
3. **Require `fw.py` + `e140_atlas.json` in every RE brief:** Remind workers that `~name [ep7-lead]` is an unverified lead (`AGENTS.md` Rules 6–7) and to pack queries with `fw.py batch`.
4. **Compact or reset proactively:** When the context watchdog warns (or after 3–4 completed subagent dispatches / ~80k–120k tokens), recommend `/compact` or finish the current phase cleanly and start fresh.
5. **Never collide with active worktrees:** Check `git status` and `.worktrees/` before editing the primary working tree; use `Workspace="share"` or a dedicated `.worktrees/<topic>` branch for parallel work.
