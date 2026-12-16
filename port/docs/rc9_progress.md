# rc9 integration progress
Done: worktree .worktrees/rc9-int (feat/v050-rc9); merged sidebar + movie-crash (only atlas stats conflict); verify_movie_diorama_emu wired into test_em10iv_emu.mjs.
BLOCKED: full regression fails at "installer test release" (build_em10iv.py --release v0.0.0-instregress --film-entry full-ux --sharp-off --fw-version 0.5):
  SECTION-TAIL POLICY VIOLATION: edit at 0x60f0773c..0x60f07744 (8 B) is NOT inside any proven loaded section tail and NOT an allowlisted hook/data site
  Cause: feature_art_atlas (sidebar branch) now relocates a1_rects (edit "a1_rects -> relocated copy (32->52 entries)" at 0x60f0773c);
  port/config/e140.json hooks allowlist only has 0x60f07734 (8 B) and 0x60f07744 (8 B), not 0x60f0773c.
Next: decide whether to add {"site":"0x60f0773c","length":8} to the allowlist in e140.json (config change, needs owner decision / sidebar author), then rerun:
  node port/scripts/test_em10iv_emu.mjs | tail -n 40 ; python3 port/scripts/build_em10iv.py --package-all | tail -n 30
  then build rc9 (flags in task), modules.json estimated_bytes, docs (phase4 sec 38/39, known_issues).

## Second block (after 59c487b allowlist entry)
Regression now fails at the same installer step: SECTION-TAIL POLICY VIOLATION: edit at 0x60c50425..0x60c5042a (5 B).
Edit: "ART sidebar icon draw, slot 0: name card + value strip (ux_sb_draw_first)" (feature_art_ux, sidebar branch): a new 5 B hook site, not allowlisted.
Per instruction: no further allowlist entries added by this agent. Needs owner decision.
