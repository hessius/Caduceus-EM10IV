# Handoff — E140 grain/halation (2026-12-07)

## Read this first

Project: Caduceus port for Olympus OM-D E-M10 Mark IV (`E140`, fw 1.1, TruePic VIII).
Working tree: `/Users/jesperhessius/Dev/Caduceus-EM10IV`.
Current `main`: `7059cc7` (after PR #105). Default camera-tested package: `02ac3a21…`.
Full suite: **15 targets**, 0 inter-section gap bytes, 0 `clr aN`, all PASS.

Hard rules: never modify `refs/` or `PROJECT_PLAN.md`; never flash hardware or instruct flashing;
every address must be E140-verified; code/data only in proven loaded section tails; label everything
`camera-tested`, `emulator-only`, or `analysis/guess`.

## Camera-tested results

- Base curve + LCD tint are in the default build and camera-tested.
- IR swap is opt-in/emulator-only.
- Historical stock Grainy Film JPEG (`tmp/PC060070.JPG`): **very heavy fixed grain**, monochrome.
- Host test 1 (halved gain tables, firmware `a0773b1c…`): ART5/6 show **look colour**; grain
  very subtle/absent; ART2 no glow.
- Host test 2 (stock gain tables, firmware `02ac3a21…`, same pack): ART5/6 show **visible but still
  fairly subtle grain**; ART2 still **no glow**.
- Quick menu: only **top-level** art modes are listed and show look names; ART subtypes/variants are
  not listed, so variant slots keep the stock top-level name. This is a UI limitation, not only a
  label-builder bug (#91).

Conclusion: the Grainy Film **host route preserves colour**; grain responds to the gain tables but is
weaker than stock; the Soft Focus host route does **not** preserve glow.

## Key code / addresses (E140, analysis/guess unless noted)

### Grain
- Selector function: `0x603c227d`:
  - `2561 -> combiner 34` at `0x603c2290`
  - `2562 -> combiner 35` at `0x603c2295`
  - `2817/2818/2820 -> 36/37/38`
- Combiner table `0x60522200`; handlers:
  - 34 `0x603addeb` → `0x603ad7ce` (LFSR at `0xa2737734`)
  - 35 `0x603adef9`
  - 36 `0x603adf83`
  - 37 `0x603adfdc`
  - 38 `0x603ae081`
- Gain tables: `0x604ed5fe` (`110/300/600`), `0x604ed604` (`50/75/100`).
- E-M5 II blueprint (reference only): combiners 35 Fine / 36 Film; job ctor tile `0x8001` at
  `job+13732`, flag `0x80`, work-list hooks at E-M5 II addresses in
  `port/docs/cross_port_research.md`.

### Bloom / halation
- Soft Focus weight function: `0x603ad6db` (matches E-P7 shape).
- Handlers 11/12: `0x603adc8d` / `0x603adcb8`.
- Art Effect flag candidate `0x603f7a3c` is conditional and not reached on Color Creator/default ART1 S1.
- No job/work-list hook that sets flag `0x80` has been found. Halation is still open (#99).

## Existing opt-in modules

| Module | Target | Installer | Status |
|---|---|---|---|
| `feature_grain_gain` (halve tables) | `caduceus_both_grain_host` | `--features grain-low` | emulator-only; camera shows subtle grain |
| `feature_grain_select` (effect_id 2 → 35) | `caduceus_both_grain_select` | `--features grain-select` | emulator-only; selector not reached on stock S1 |
| `feature_ir_swap` | `caduceus_both_ir_swap` | `--features ir-swap` | emulator-only |

Default build has base curve + LCD tint; grain modules are not default.

## Build / test commands

```bash
node port/scripts/test_em10iv_emu.mjs
python3 port/scripts/build_em10iv.py --package-all
python3 port/scripts/caduceus_install.py --yes --film-entry both \
  --features grain-low --out "camera_test/SD card files (grain-low)" --force
```

Camera test packs are in `camera_test/` (gitignored):
- `caduceus_grain_host_test.zip` — `02ac3a21…` + host pack (ART2 Glow, ART5 Warm, ART6 Cool).
- `caduceus_grain_low_test.zip` — `a0773b1c…` + halved tables + host pack.
- `LOOKS_grain_host.bin` — 8 looks; records 6/7 = Grain Warm/Cool.

## Next experiments (ordered, one camera session each max)

1. **ART5 vs ART6 comparison**: determine which grain level is already stronger. If ART6 (combiner 35)
   is stronger, the selector route is promising.
2. **Force Film 35 on ART5**: build `caduceus_both_grain_select` + host pack with slot 6
   `effect_id=2`; compare to stock-gain host. This tests the selector hook without changing tables.
3. **Gain tuning**: if tables work, try 1.25× / 1.5× stock values instead of half; keep one variable
   per camera session.
4. **Halation**: do not use ART2 host. Find the E140 job/work-list flag path, then port 11/12 tint math.
   This is a larger RE task; see #99.

## Files to read

- `port/docs/cross_port_research.md` — E-M5 II/OM-3/E-M10 techniques.
- `port/docs/grain_bloom_port_status.md` — address map and failed routes.
- `port/docs/grain_gain_experiment.md` — halved-table camera result.
- `port/docs/grain_select_experiment.md` — selector module.
- `port/docs/art_effects_avenue.md` — ART/quick-menu behavior.
- `port/config/e140.json`, `port/config/modules.json`, `port/scripts/build_em10iv.py`,
  `port/scripts/caduceus_install.py`.

## Paste-ready prompt for the next agent

> Read `port/docs/handoff_grain_halation.md` first, then inspect the current `main` and run
> `node port/scripts/test_em10iv_emu.mjs`. Continue the E140 grain/halation work from the handoff.
> The immediate goal is to establish whether the Grainy Film host's grain can be made visible/stronger
> using the selector (combiner 34/35) and/or gain tuning; halation is separate and still needs the
> 11/12 + job/work-list flag route. Do not flash hardware or instruct flashing. Keep camera tests to
> one discriminating session at a time and present the exact package/hash and what to compare.
> Return a concise status with files changed, emulator evidence, and the next camera test.
