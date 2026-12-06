# Grain, bloom and halation on E140 — feasibility and mapping

**Status:** `analysis/guess` from static bytes and E-P7 design comparison. No firmware change yet.
**Issues:** #37 (Tier -1 extended effects), #39 (Tier 1).

## 1. E140 has the stock engine

The earlier audit said "only data bytes; zero effect code." That is too pessimistic. E140 contains the
same grain and bloom tables as E-P7:

| Thing | E140 | E-P7 | Evidence |
|---|---|---|---|
| Grain gain table (two-pass) | `0x604ed5fe` = `110/300/600` | `0x604ec0ce` | bytes |
| Grain gain table (single-pass) | `0x604ed604` = `50/75/100` | `0x604ec0d4` | bytes |
| Bloom/Soft-Focus weight table | `0x604ed57a` = `600,653,707,760,680,600,520,440,360,280,200` | `0x604ec02e` | bytes |
| Soft-Focus key test | `0x603ad6e1` compares `0x01010065` | same key | disassembly |
| Bloom weight function | `0x603ad6db` | `0x6039fee8` | same instruction shape |
| Param builder using table base `0x604ed5f0` | `0x603aa1b3` → `0x603445d1` | — | disassembly |

So E140 has the **stock grain/bloom stages**. What is missing is the COLOR/look wiring and the
per-look fields, not the image processing itself.

## 2. What E-P7 does

E-P7's per-slot controls come from **profile slots** (`P`, `P2`, `P3`, `AP`) plus the **Extras** page.
Grain is enabled for COLOR by:

1. hooking the work-list builder (`0x6035749f`) to add the grain stage for key 11;
2. hooking the combiner selector (`0x603b5249`) to map the stage to combiner 31/32;
3. writing the per-slot grain level to `request+1828`;
4. reading `slot+24` (grain), which is a profile byte, not a look byte.

Bloom/halation reuses the stock **Soft Focus** passes: set job flag `0x80`, let the stock work list push
reduce/upscale/blend, and let the stock selector map them to combiner 11/12. The weight comes from the
Soft Focus level or a fixed table; halation uses the same passes with a red tint.

E-P7 stores grain/NR/Sharp per profile, never in `LOOKS.BIN` (`PACKS.md`). Some Art filters have their own
settings (`981..986` = Film Grain Effect / Monochrome Color for values 57–59), but that is not a generic
31-slot block.

## 3. E140 per-slot reality

E140 has **no** `P/P2/P3/AP` profile slots and no `1645..1707` records. It therefore cannot simply enable
the E-P7 Extras wheel.

E140 does have some per-slot settings:

- `Film Grain Effect` strings: Off / Low / Medium / High.
- sids `981–983` (4 values) and `984–986` (5 values).
- `Monochrome Color`, `Art Effect`, `Midtone Area Adjust`.

These belong to a few Monochrome/Art slots, not every slot. Repurposing them can give a control for those
slots, but not a universal per-slot page.

## 4. Recommended data model

Use the existing `LOOKS.BIN` v4 fields, which are already Control Panel-compatible:

- `+24 grain` (0–3)
- `+28 effect_id` / `+29 effect_strength` (bloom/halation)
- `+47 bloom_tint` (0–4)
- `+30 vignette` (already present, currently unused)

The core can read these per look and drive the stock E140 grain/bloom stages. This gives **every look/slot**
a setting without a new camera menu and without changing the look format.

A camera-side UI can come later:

1. repurpose `Film Grain Effect` (sids 981–983) for the slots that expose it;
2. add a generic Extras-style page for all 31 ART slots (much larger UI project);
3. or keep the camera UI stock and configure everything from the Control Panel.

## 5. Implementation phases

1. **Map E140 work-list/selector** for grain (job key 11/12, stage 0x0901/0x0902, combiner 31/32).
   E-P7 sites are leads only; every E140 address must be checked.
2. **Grain for look jobs** — read `LOOKS.BIN +24`, set the grain level, verify in `om-emu` with a
   synthetic job and a JPEG diff.
3. **Bloom/halation** — set the Soft-Focus flag, use the stock passes, read effect/tint bytes; verify
   memory/latency.
4. **Control Panel fields** — expose grain/halation/vignette per look.
5. **Optional camera UI** — only after the data path is stable.

## 6. Risks

- E-P7 grain history includes a misaligned word read crash and a no-grain bug from call-order fixtures.
  Every table must be aligned; fixtures must follow the real call order.
- Bloom needs two full-size 2 B/px buffers (about 40 MB at 5184×3888 on E-P7); E140 memory must be
  probed before enabling it.
- Section tails only; no inter-section gaps. Hooks and code must fit proven tails.

## 7. Lowest S/S

Unchanged: the AE builder at `0x60433f20` already implements `sid1146 ? sid1147 : unset`; the stock
Custom D1 → ISO-Auto Set page hides the row. Viable avenues:

1. find the page-specific filter/count (we have the row table `0x61137d00` and sid 1147 at `0x61137dac`);
2. replace the existing "Default" row with sid 1147 rather than adding a third row;
3. build a custom page/row as a last resort.

This remains a parallel trace; grain/halation are the higher-value priority.

## 8. Menu check: Monochrome has no Film Grain control (2026-12-05)

`om-emu` menu walk on stock E140:

- **Shooting Menu 1 → Picture Mode → Monochrome → right**
- The detail page contains only **Sharpness, Contrast, Color Filter, Monochrome Color, Gradation**.
- There is **no Film Grain Effect row**.

So the `Film Grain Effect` strings and sids `981–986` are not exposed on the E140 Monochrome page. They
may belong to an Art Filter/movie path, or be dormant. Repurposing them is not a simple "turn on the
hidden grain setting" route.

This strengthens the recommendation: use the per-look `LOOKS.BIN` fields and wire the stock grain/bloom
stages, rather than relying on an existing camera menu control.

## 9. Combiner callers and stock-shot probe (2026-12-05)

Static:

- The E140 bloom weight function `0x603ad6db` is called from `0x603adcc2` and `0x603add16`.
- The surrounding combiner setup (`0x603adc8d..`) writes mode `0x00200001`, stage `3822`, and the
  A/B gains; this is the same shape as E-P7 combiner 11/12. It confirms the bloom path is wired, not dead data.

Emulator probe:

- Armed a read breakpoint on the grain tables (`0x604ed5fe`, `0x604ed604`) and ran a stock **S1** in the
  default picture mode.
- **0 hits.** So the default still path does not read the grain tables; grain is mode-specific (Art
  Grainy Film / movie / another path) or dormant.
- Next probe should select the stock Grainy Film Art filter (or movie) and repeat the breakpoint to capture
  the caller PC, then map that caller to the COLOR/look path.
- Reusable probe: `port/scripts/emu_harness/probe_grain_reads.mjs` (default: two-pass grain table; `--addr`,
  `--tokens`).

## 10. ART mode-dial probe (2026-12-05)

E140's mode-dial table names `ARTFILTER` at code `0x33`. In the scripted session:

- `switch:mode_dial=3` selects the ART position (the screen shows `ART1`).
- Pressing `ok`, `right`, `down`, or `menu` from that state did not leave
  `SS_COMMON/ID_ST_CA_REQ_DISP`, so the stock ART-filter picker did not open in the script.

Next probe options:

1. use Live Control/SCP navigation after a half-press;
2. set the ART filter property directly through the property setter;
3. brute-force the `sid 111` ART values (8..27) with a grain-table breakpoint and S1, which avoids the picker
   entirely if a property write is found.

## 11. ART property-setter probe (negative, 2026-12-05)

The host exposes the nav session's `set_group`, so I tried to bypass the ART picker:

- `set_group(111, [8])` succeeds.
- `setting:111` still reads `20`; the setter likely needs the full 13-u32 group record, not a one-element record.
- A grain-table breakpoint on `0x604ed5fe` during **S1** still reports **0 hits**.

So the shortcut did not select a grain-bearing ART filter. The allowed record list starts `[7], [1], [2], [3], [4], [5], [6], [8], [9], [100]…`; the full group schema or
Live Control/SCP route is still needed.

## 12. Full `sid 111` group record (negative, 2026-12-05)

`e140_settings.py --sid 111` shows a 1600-byte, type-64 group. Records are 64 bytes (16 u32); the first
u32 is the value and the rest are zero. `set_group(111, [8, 0×15])` succeeds, but `setting:111` still
reads **20**, and S1 still reads **0** grain tables.

So this group is the allowed-mode table, not the current ART filter selector. The current filter/value
lives elsewhere (scalar property or Live Control/SCP state). The ART picker route remains the next step.

## 13. Camera check: Grainy Film has no grain control (2026-12-06)

User photos show E140 **Grainy Film I** exposes only **Color Filter** and **Color** in its left menu;
there is no `Film Grain Effect` row. The stock ART UI therefore cannot set grain or halation for a
look. The per-look `LOOKS.BIN` + pipeline-hook route is the only viable grain/halation path; an
inference-based E-P7-shaped port would need explicit approval because the emulator cannot select
Grainy Film to capture the caller.
