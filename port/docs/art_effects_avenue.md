# ART entry picker, art effects, and per-slot controls (E140)

**Status:** `analysis/guess` from the user's camera UI description + static E140 strings. No firmware change.
**Related:** #37 (grain/halation), #20 (ART UI).

## 1. UI map from the camera

- Entering ART mode (from another mode or on boot) opens the **ART filter picker**.
- **Left/right** selects the filter.
- **Up/down** moves through the left-hand menu:
  - **Up** = exposure/brightness.
  - **Down** = **Art Effects** (Pinhole, Vignette, etc.).
- On filters that support it, **additional items** appear below Art Effects; go down, then adjust left/right.
- The same menu opens by tapping the **bottom-left ART button**.
- The **OK quick menu** also has an art-mode switcher, but it only lists **16** base filters and does not expose the per-filter customisation. Changing filters there works.

## 2. Why this matters

The E140 Art Filter menu already has a per-filter effect surface. That is the closest native equivalent to
E-P7's profile Extras page. It may give us:

1. **Bloom/halation** through the stock **Soft Focus** art effect (the same stock pass E-P7 reuses:
   reduce → upscale → blend; combiner 11/12).
2. **Grain** through a filter that exposes **Film Grain Effect** (the E140 strings exist:
   `Film Grain Effect Off/Low/Medium/High`; sids `981–983` have 4 values).
3. Per-slot strength/variant items for other effects.

## 3. Hypotheses to test

- **H1:** our look mapping preserves the stock Art Effect bits, so a look in a Soft Focus-capable ART slot
  gets the stock glow without extra code.
- **H2:** a **Grainy Film** slot exposes Film Grain Effect; if we map a look to that slot while preserving
  the grain stage, grain becomes per-slot.
- **H3:** the “additional items” are the `981–986` settings; reading them in the image pipeline can give a
  grain level/effect strength without a new menu.

H2/H3 are the important ones for grain. H1 is the quick win for bloom/halation.

## 4. What to verify

1. Which ART filters expose the additional items, and what are their labels?
2. Does Grainy Film expose `Film Grain Effect` Off/Low/Medium/High?
3. With the current look build, does selecting Soft Focus/other art effect change the JPEG as expected?
4. Does the effect survive when the slot is a film sim (our effect-key remap)?

## 5. Quick-menu note

The OK quick-menu list is a **16-entry base-filter surface**. The new label hook (kinds 1/2) now shows
film-sim names there for the 16 it lists. The I/II/III variants (slots 16–30) are only in the full ART
picker; expanding the quick menu to 31 is a separate UI change.

## 6. Camera photos: the ART UI route is narrower than hoped (2026-12-06)

User photos in `tmp/`:

- `ArtGrain.MainArtMenu.png` — ART5, central label **“Grovkornig Film I”** (Swedish Grainy Film I).
- `ArtGrain.ColorFilterMenu.png` — Grainy Film I left menu: **Filter R** and **Color N**; submenu
  **“Färgfilter: Röd”** with `N Ye Or R G`.
- `ArtGrain.OSDCameraView.png` — ART5 live view.
- `ArtSofFocus.QuickMenu.png` — the OK quick menu: bottom strip ART2..ART8, central label **“Mjuk Ton”**
  (Soft Tone), ART4 selected.

Findings:

1. **Grainy Film I has no Film Grain Effect setting.** The only per-filter items are Color Filter and
   Color. The `Film Grain Effect` strings/sids are not exposed on this E140 screen.
2. **The quick menu is a separate localized OSD surface.** It shows stock Swedish names, not our
   film-sim labels. The label-builder kind-1/2 change did not reach it and was reverted.
3. **Soft Focus/glow was not observed.** No Soft Focus art-effect control was found in these menus.

Consequences:

- The stock ART UI cannot drive grain or halation on E140. Those must come from the per-look
  `LOOKS.BIN` fields plus image-pipeline hooks.
- Quick-menu labels need a separate renderer/table hook, not the label builder. That is a UI-only
  follow-up.

## 7. Swedish UI and the quick-menu label path (2026-12-06)

The camera photos are in **Swedish**:

- Main picker: ART5 **“Grovkornig Film I”**.
- Quick menu: ART4 **“Mjuk Ton”**.
- Grainy Film I left menu: **Filter R**, **Color N**; no Film Grain Effect.

The port's label tables may be tied to the English string IDs, while the quick menu resolves
**localized** names. That would explain why the same hook works in the main picker but not the quick
menu.

Cheap discriminator: set the camera language to **English** and re-open the quick menu.

- If the quick-menu names become film-sim names, the fix is localized string-ID mapping.
- If they remain stock, it is a separate renderer/table and needs its own hook.

The quick-menu photo also shows only 8 entries at a time (ART2..ART8, arrows), consistent with the
16-base-filter surface rather than the 31-slot full picker.

## 8. Camera result: host colour vs grain/glow (2026-12-07)

- ART5/6 (Grainy Film slots) with a look assigned: **colour works**.
- Grain with the halved-gain build: **very subtle or absent**; only a slight ORF/JPEG texture difference.
- ART2 Soft Focus host: **no glow**.
- Quick menu: it does **not** show ART subtypes/variants. Top-level art modes show the look name; variant slots keep the stock top-level name. The earlier "quick menu broken" observation is largely this UI limitation, not only a label-hook failure.
