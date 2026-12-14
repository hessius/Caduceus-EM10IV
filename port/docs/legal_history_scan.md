# Legal / history scan (issue #40)

Date: 2026-12-14. Scope: every reachable object in `hessius/Caduceus-EM10IV`, including all branches, tags and
`refs/pull/*` (87 refs, 289 commits, 2,584 objects, 1,040 blobs; pack 1.8 MiB), from a fresh `git clone --mirror`
plus `git fetch origin '+refs/pull/*:refs/pull/*'`. Read-only: nothing was scrubbed or rewritten.
Label: static scan of git history (`analysis`), not a legal opinion.

## Method

```
git clone --mirror <origin> m && cd m && git fetch origin '+refs/pull/*:refs/pull/*'
git rev-list --objects --all                      # path of every object
git cat-file --batch-all-objects --batch-check    # size of every blob
git cat-file --batch  (all blobs) | regex scan    # contents
git log --all --format='%an <%ae>|%cn <%ce>'      # commit metadata
```

| Check | Result |
|---|---|
| Paths with `.bin .rom .dump .elf .img .orf .zip .jpg/.jpeg .nef .dng .cr2 .tar .gz .7z` | 0 |
| Paths under `firmware/ refs/ dist/ camera_test/ sdcard_staging/ SD card files/` | 0 |
| Blobs over 500 KB | 1: `port/docs/test_logs/binary_audit.md` (502,316 B, text log) |
| Magic headers at blob start (`OE` firmware container, ELF, TIFF/ORF, JPEG, ZIP, gzip, 7z) | 0 |
| Images | 9 PNG under `docs/images/v0.3.0/` (camera screen captures); no EXIF/GPS/text chunks (only IHDR/IDAT-type chunks) |
| GitHub/AWS/OpenAI-style tokens, private keys, `password=`/`token=` assignments | 0 |
| E-mail addresses in file contents | 0 |
| `/home/<user>`, `C:\Users\<user>` paths | 0 |
| `/Users/jesperhessius` absolute home path | 4 occurrences in 2 files, in history only (absent from current tree): `port/docs/handoff_grain_halation.md`, `port/docs/test_logs/phase3_regression.md` (stack traces) |
| "EXIF:" text hits (12) | Benign: feature-audit prose about camera Auto-ISO/EXIF, not image metadata |
| Commit metadata | 2 author identities: `hessius <hessius@me.com>` (public GitHub identity) and 1 commit by `Jesper Hessius <jesperhessius@MacBook-Air-som-tillhor-Jesper-2.local>` (local machine hostname in the author e-mail) |

## Findings

1. Low: the macOS username (`jesperhessius`) appears in 4 stack-trace/path lines in historical versions of two docs. No credential value.
2. Low: one commit carries a local hostname-style author e-mail.
3. Informational: 500 KB guard threshold is exceeded by one text log only (guard exempts text-like files).

No firmware, ROM, RAW, bootloader or reference-repo content, and no secrets, found in any ref.

## Verdict

PASS for the legal/firmware-redistribution criterion: nothing prohibited is in history. The two low findings are
personal-data hygiene only; rewriting history was not done (out of scope, destructive for 87 PR refs). The maintainer
can accept them or scrub them deliberately.

## Ongoing controls

- `repository-guard.yml`: selftest, tracked-file scan, and a job step that commits a synthetic fake `.BIN` (OE magic + zeros) in a throwaway repo and asserts the guard rejects it.
- `launcher-test.yml`: runs the Windows/Linux/Mac launchers against fake stock files on `windows-latest`, `ubuntu-latest`, `macos-latest`; asserts non-zero exit, a clear size/SHA-256 mismatch message, and no output written.
