# Development notes

Read [`AGENTS.md`](../AGENTS.md) first: it holds the hard safety rules. Verified addresses and tools are in
[`port/docs/FACTS.md`](../port/docs/FACTS.md).

## Status

- Release history and per-feature verification labels: [`RELEASE_NOTES.md`](RELEASE_NOTES.md).
- Camera results: [`phase4_hardware.md`](../port/docs/test_logs/phase4_hardware.md).
- Open issues: [`known_issues.md`](../port/docs/known_issues.md).
- Roadmap: [tracker #35](https://github.com/hessius/Caduceus-EM10IV/issues/35).

## Building and testing

- Rebuild the current release without a toolchain:
  `python3 port/scripts/build_em10iv.py --from-edits port/releases/v0.9.0/edits.json --dist dist/v0.9.0`
- Release build from source (needs MN10300 binutils, `bash port/scripts/setup_toolchain.sh`):
  `python3 port/scripts/build_em10iv.py --release v0.9.0 --film-entry full-ux --fw-version 0.9.0 --sharp-off --ir-swap --lens-corr --screenshot --small-target --pro-capture --menu-a2 --high-res`
- Full emulator regression (needs om-emu in `refs/om-emu`, next to this folder as `../om-emu` or `../om-emu-main`, or at `$OM_EMU_DIR`): `node port/scripts/test_em10iv_emu.mjs`
- All development targets and the binary audit: `python3 port/scripts/build_em10iv.py --package-all`
- Boot the exact release artifact: `node port/scripts/emu_harness/verify_release_artifact.mjs dist/v0.9.0 --ux art`
- README screenshots: `node port/scripts/emu_harness/capture_readme_shots.mjs`

The `Build Caduceus` launchers drive `port/scripts/caduceus_install.py`, which applies the published release recipe and
the stored option combinations in its `variants.json`. For a new release, build the recipe, then update `RELEASE_TAG` there.

**Diagnostic builds.** `--rs-probe`, `--space-probe` and `--space-probe-early` are test tools for developers. They are
never part of a release and the installer doesn't offer them. The shutter probe is the starting point for #123; the
space probe is needed once more before anything uses the extra memory areas it found (`port/docs/space_sources.md`).

## Repository layout

```
port/config/              E140 target definitions (sections, hooks, RAM slots)
port/patches/             modular MN10300 patch builders
port/scripts/             builder, audits, om-emu harness, installer
port/control_panel/       E140 Control Panel export target
port/releases/<tag>/      committed, reproducible recipe for every flashable build
port/docs/                address map, architecture, space audit, test logs
docs/                     user guides and release notes
firmware/stock/           stock E140 v1.1 input (git-ignored)
dist/<tag>/               flashable SD-card trees (git-ignored)
refs/                     read-only upstream references (git-ignored)
```
