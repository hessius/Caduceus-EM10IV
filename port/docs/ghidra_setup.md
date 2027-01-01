# Ghidra + MN103 add-on for E140 (issue #169)

Read-only analysis tool. Everything lives in `~/Tools/ghidra-mn103/`, outside the repo. The add-on is GPL-3.0-or-later: use it as a tool,
copy nothing from it here. Never commit Ghidra projects, exports or decompiled output.

## Versions
- Ghidra 11.4.2 (`ghidra_11.4.2_PUBLIC_20250826.zip`, SHA-256 `795a0207...e037a6`, matches the release page), JDK `openjdk@21` (Homebrew).
- Add-on `nsud-dev/ghidra-mn103` commit `9e305675`. `MN103/` copied to `<ghidra>/Ghidra/Processors/`, then
  `support/sleigh .../MN103/data/languages/mn103.slaspec`.
- Heap cap: `MAXMEM=4G` in `support/analyzeHeadless` (its default is 2G).

## Import
- Input: the verified blob `tmp/fwcache/e140_0100.dec.bin` (main checkout), SHA-256 `5f2bfb36...ade1fa5` as in `fw.py info`.
- **Base is `0x60020020`**, not the README's `0x60021020` (other bodies).
- Language `MN103:LE:32:AM33-2`, compiler spec `ptrregs`, raw binary, `-noanalysis`, program `e140`.
- Pre-scripts, in order: `MN103AddRamBlock 0x61920020 0x026dffe0` (E140 globals are at 0x61fxxxxx, below the script's default),
  `MN103LoadSymbols exports/e140_symbols.csv` (from `e140_atlas.json`; unverified names carry the prefix `ep7lead_`), `MN103FixCallFrames`.
- Skipped, because they are written for other bodies: section blocks, register labels, stock params/sigs, `import_block0.sh`.
- About 55 s, no auto-analysis. 689 functions named, 745,613 instructions reached by following flow.

## Decompiling functions
`. ~/Tools/ghidra-mn103/env.sh; dc <name> 0xADDR 0xADDR ...` writes `exports/<name>.c`. It creates the functions, fixes the call frames,
recovers switches and decompiles. Grep the result; do not print it whole. One run at a time per project (Ghidra locks it).

## Check against `fw.py dis` (objdump)
`python3 ~/Tools/ghidra-mn103/scripts/cmpdis.py` (run from the repo) compares instruction boundaries and mnemonics, not operands.
Result 2026-12-23: `0x60947e63`, `0x609443b8`, `0x60945688`, `0x607f479b`, `0x6092db34` (139 instructions) and 200 randomly sampled runs
(66,362 instructions): **0 boundary mismatches, 0 mnemonic differences**.

## Limits
- With `-noanalysis`, a function reached only through a table is missing until it is created. `getReferences` is incomplete: use `fw.py xref`.
- Virtual calls show as `(**(code **)(*obj + N))(...)`; the target class must be found by hand.
- Decompiled C is `analysis/guess`. Confirm hook sites and clobbers with `fw.py dis`.
