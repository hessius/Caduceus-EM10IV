# Movie recording crash in ART mode with Neon Night (rc8)

Status: IN PROGRESS (2026-12-16). Research only, no patches changed. Labels: `camera-tested` / `emulator-only` / `analysis/guess`.

## Report (`camera-tested`, rc8)
Recording crashes in ART mode with Neon Night, Grain Low, Halation High, Halo Blue, Glow Bloom, Shadow Tint Blue/Med, Highlight Tint Orange/High, Sharpness Med, Border White +2.
Not known: freeze/reboot/abort, when, movie size, other looks, CRASH.BIN.

## Facts so far
- Neon Night is look 13 = slot 12 (0-based) in the shipped starter `LOOKS.BIN` = **Diorama II** (pm 106, variation 2). If the user runs another file this does not hold.
- Earlier camera-tested movie slots: Grainy Film I, Soft Focus, Pin Hole I, Pop Art II, Cross Process II. Diorama was never recorded.
- Sid 878 was stock Diorama II Add Effect; `feature_border` redirects it to `0xF5F1[11]` (Border, White +2 = 9).

## Leads
- A. Stock movie code specific to pm 106 (Diorama) that does not look at the effect key: open.
- B. A reader of sid 878 for Diorama II gets the Border value: open.

### Lead A, found so far (`analysis/guess`)
- Stock movie recorder module `0x60325300..0x603285xx` special-cases pm 106: `0x60314c3a` sets movie kind `0xa2730f5c` = 3 (time-lapse
  type, same as speed (+8 of `0xa2734e52`) != 100); `0x60327090` and `0x603272a7` (kind 3, pm 106) take their own branch; `0x603270fe` passes one frame
  in rec+1484 (`rec+128 % rec+1484`), `0x6032723b` returns 2. None of them looks at the effect key, so a look in a Diorama slot still records in this mode
  while `feature_movie_rate` removes the matching 2 fps divider in readers A and B.

- Meaning (static): `0x60314c10` (called from `0x60327f09` at record start) sets kind 3 for pm 106 at speed 100 without Log. `0x60327271` then gives every
  captured frame a repeat count from table `0x604e3458 + 28*fps_idx + 22` (2 at 24/25/30p, 3 at 50p, 4 at 60p), stored in frame struct +44 (`0x60338814`),
  and the output frame number advances by that count (`0x6033f6b2..0x6033f6c5`). Stock feeds this mode 2 fps (divider); rc5+ `feature_movie_rate` feeds it
  the full rate, i.e. 30 captured x 2 = 60 encoded fps at 30p. Candidate cause: recorder overload. NOT shown on hardware.

## Done / Next steps / commands
- Next: find pm 106 compares in movie code; find sid 878 users; trace message A+356.
