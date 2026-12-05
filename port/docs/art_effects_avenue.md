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
