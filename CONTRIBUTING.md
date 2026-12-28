# Contributing

Thank you for helping. This mod changes camera firmware, so a mistake can leave someone's camera unusable.
The rules below are mostly about one thing: everyone should be able to see **what has been tried on a real
camera and what has not**.

You don't need to know Git or open source well. Ask in an issue or a draft pull request; unfinished work is
welcome. If you work with an AI agent, it reads [`AGENTS.md`](AGENTS.md), which has the technical safety rules.

## Words we use

- **Fork / branch:** your own copy of the project, or your own line of changes inside it. `main` is the shared,
  released version.
- **Pull request (PR):** a proposal to add your branch to `main`. It is reviewed before it goes in.
- **Draft PR:** a PR that isn't ready yet. Use it to ask questions early.
- **CI checks:** automatic tests that run on every PR. A red cross means something needs fixing.

## How a change gets in

1. **Say what you plan** in an issue first if it is a new feature, so two people don't build the same thing.
2. **Branch from `main`.** As a collaborator, name your branches `<your-username>/<topic>`, for example
   `jbierling/small-af`. Don't push to other people's branches.
3. **One feature or fix per PR.** Small PRs get reviewed quickly; very large ones may be sent back to be split.
4. **Open the PR as a draft**, fill in the template, and mark it ready when the checks pass.
5. **The maintainer reviews and merges.** Please don't merge your own PRs.

## Say what has been tested

Label every claim, in PRs, docs and comments:

| Label | Means |
|---|---|
| `camera-tested` | You saw it work on a real E-M10 IV. Say which build, and what you did. |
| `emulator-only` | It ran in `om-emu`, but not on a camera. |
| `analysis/guess` | Worked out from reading code; not run. |

- "The build succeeded" or "the tests passed" is **not** camera testing.
- If you tested only part of a change, list the parts separately.
- If the code changed after your camera test, say so.
- An AI agent cannot camera-test anything. Only write `camera-tested` for what **you** saw on **your** camera.
- Untested work is fine to submit. Hidden uncertainty is the problem.

## Keep out of a PR

- **New features are off by default** until they are camera-tested and the maintainer decides otherwise.
- No version numbers, `port/releases/` folders, README or installer changes. The maintainer does releases.
- No regenerated test logs (`port/docs/test_logs/binary_audit.md`, `phase3_regression.md`).
  Camera results you add by hand to `phase4_hardware.md` are welcome.
- **Never** commit firmware files or anything built from them (`.BIN`, `.zip`, dumps).
- Don't publish GitHub releases or tags. To share a test build of your own, ask first.

## Before you flash your own camera

Read "Camera pre-flight" in [`port/docs/agent_release_ops.md`](port/docs/agent_release_ops.md). Keep a restore
card ready, and never touch the bootloader or update routines.

## Credit and licence

Contributions are under the project's [licence](LICENSE). If you use someone else's code or method, add it to
[`NOTICE`](NOTICE) with its licence.
