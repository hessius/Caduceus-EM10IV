# E-M10 IV: wide colour mix with channel swaps, per-look Noise Filter

Adds what the panel lacks for firmware [v0.5.2](https://github.com/hessius/Caduceus-EM10IV/releases/tag/v0.5.2) of the E-M10 IV port; goes with the issue on the wide colour mix and per-look Noise Filter.

- A look may hold `matrix` values up to ±128. Only the E-M10 IV profile (`mixMax`) widens the sliders and offers Swap R/B, R/G and G/B.
- E-M10 IV export: a mix beyond ±64 is stored halved with v4 extension +10 = 1, and read back on import. Other looks are unchanged.
- E-M10 IV export: record +24 is now the look's Noise Filter, and the profile shows the Noise reduction control.
- E-P7 card files clamp a wide mix to ±64. Say if you would rather the E-P7 export refused such a look.

Tests: `npm test` and `npm run build` pass. New tests cover the halved storage, the round trip and the E-P7 clamp.

Camera: no look exported from the changed panel has been tried on a camera. A full red/blue swap and monochrome mixes at this scale were right on an E-M10 IV with files made by the port's own tool, on a test build before v0.5.2. The R/G and G/B swaps have not been tried. Firmware older than v0.5.2 applies a wide mix at half strength, and firmware v0.3 read record +24 as grain.
