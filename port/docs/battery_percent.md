# Battery percentage in live view (E140 v1.1): design research

Status: research in progress, no patch. Labels: `camera-tested` / `emulator-only` / `analysis/guess`.
Everything here is `analysis/guess` (static disassembly of the stock 0x100 image) unless marked otherwise.
Leads only (Rules 6-7): `caduceus-em10ii` `feature_osd` (E120). No E120 address is used here.

## 1. `0xa2715cc2` is a stepped, falling-only level, not a percentage
- Values written: 100, 60, 30, 5, 1 (`0x6005faa8`: 8-bit battery reading against 4 thresholds), 0 = "not read yet" (`0x6005f71d`).
- Writer `0x6005fb48`: stores the new level only when it is LOWER than the old one, or the old one is 0. It never rises
  until reset by `0x6005f71d` (task init). It is saved in / restored from property key 4978 (`0x6005f745`, `0x6005f727`).
- So the "100" in every row of the charge log (`camera-tested` log, usb_charging_phase2.md) only says "above the first
  threshold at start, and not seen below since". **It cannot show charging.**

## 2. Raw reading
- `0x6005f444(d0 = channel)`: 5 A/D samples 1500 us apart, first dropped, mean of 4 returned (10-bit; callers `asr 2` to 8 bit).
  Channel 1 = battery voltage, 4 = battery temperature, 6 = its reference.
- Periodic check: task `0x60061217`, every 10 s (states 1-4) or 2 s (state 5), -> `0x6005f5af`, reads channel 1 at `0x6005f67b`.
  The result stays on the stack; there is no global raw voltage as on E120.

## Done / Next
- Done: 1; first half of 2. Next: other callers, power-source gate `0xa2715d20`, count scale, icon, space.
