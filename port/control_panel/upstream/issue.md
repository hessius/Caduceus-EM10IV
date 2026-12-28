# E-M10 IV target: wide colour mix (channel swaps) and per-look Noise Filter

The E-M10 IV port supports two look settings that the panel can't author yet.

**1. Wide colour mix (v0.5.2)**
- `matrix` entries up to ±128 (in 1/128) instead of ±64. This allows exact channel swaps and stronger monochrome mixes.
- In LOOKS.BIN, v4 extension byte +10 is `matrixScale`: 0 = 1/128 (today), 1 = 1/64. Matrix bytes stay within ±64. Looks within ±64 are written byte for byte as before.
- Limit: very strong mixes came out black on the camera. The firmware now weakens them until no final coefficient exceeds about ±511. That number is our estimate, not a measured hardware limit, so the preview will overstate such looks.

**2. Per-look Noise Filter (v0.5.1 and later)**
- The firmware reads record +24 with the shared encoding (0 Camera, 1 Low, 2..5 Off, 6 Std).
- The E-M10 IV target writes 0 there, from when v0.3 used the byte for grain. It could pass the value through and show the control.

**Related: #106.** It proposes `swap` at v4 extension +7. The E-M10 IV export already uses +7/+8 for split toning, so another byte would avoid a clash. On the E-M10 IV, a wide mix already covers swaps without a new field.

I have the panel changes ready as a pull request.
