# Camera test 2 results: charging while on (`v0.0.0-autotest2`, Jesper, 2026-12-28)
Log: `port/docs/test_logs/usbchg_autotest2.txt`. Everything here is `camera-tested` unless marked. Wall adapter only, battery fairly full.

## Result: it charges in live view
| Check | Outcome |
|---|---|
| Both `.ON` files missing, adapter in | Stock USB menu, no charging |
| Both files present, adapter in | Live view stays. Start 800 mA / 8344 mV setpoints, owner 1, source 4 |
| Playback, then back | Stops (`rsn 08`), starts again by itself |
| Unplug | Stops (`rsn 02`), source back to 0 |
| Movie | Stops (`rsn 06`), stays off until the cable has been out |
| Photos while charging | Worked |
| Switch off with the adapter in | Orange light as in stock (Jesper). Not in the log, by design (R5) |

- Charged for 9.6 minutes in five periods, longest 7 min 44 s. In every row without our charge, 0x14, 0x15 and 0x3E are 0.
- Raw voltage with no cable: 766 just before charging, 775-779 one to two minutes after. It was falling (773 to 766 in 3 minutes) before that. So the battery gained while live view
  ran. How much is unknown: some of the rise can be surface charge, and volts per count is not calibrated.
- Battery sensor 90 to 78 (lower = warmer; stock stops at 48). Camera heat state 0 throughout. By hand: slightly warmer, hardly noticeable.
- Battery number: 772 (A), 768 at boot, 764 after 60 s, 780 after charging. It matches the log (steps of 4).
- No crash file reported. `TRACE.TXT` is empty because Delete was Off, so Self-test never ran. No effect on the charging result.

## Found
- With the USB menu open the log shows state `0x6002`, not the `0x6000` that `usbco_check_screen` expects. So charging won't start on the USB menu when only `USBCHG.ON` is
  used. Fails safe. Fix in the next build: trace what `0x6002` covers first.

## Still untested
The 30-minute limit, a full battery, a warm or low battery, standby, the pause and heat stops, and what a computer reads as (needs a data cable).

# 30-minute run (same firmware, Jesper, 2026-12-28)
Logs: `test_logs/usbchg_autotest2_30min.txt` (last section) and `test_logs/trace_autotest2.txt`. `camera-tested` unless marked.

- Start at raw 744 with two bars (level 60), wall adapter, live view, Sleep off. After: 764. No more warmth than in the short test.
- Charge began 84.7 s after start-up. Rows show steady charging until 1138 s, 17.5 minutes in, where the log hit its 64 KiB cap (`FILE_CAP`). Older runs were still in the file.
- **The 30-minute stop is seen in the trace, not in the log.** Event `03000075` (charge state changed) appears twice: at 86.1 s, right after the start, and at `306fe64e` = 812.6 s.
  The log shows no change at 812.6 s. If the trace clock wraps at 2^30 us (`analysis/guess`), the second is at 1886.3 s, 1800.2 s after the first. It also follows in file order.
- Battery sensor 96 to 81 in the logged part (stock stops at 48). Camera heat state 0.
- **Drain without a cable, for comparison:** 767 at 3 minutes to 747 at 27 minutes. So 30 minutes of charging in live view gained roughly what 25 minutes of live view uses.
- The level went from 100 to 60 between two rows at raw 742-747, 29.5 minutes into the drain.
- Not done yet: the computer test. The first section of this log is the wall-adapter baseline from the earlier test.

## For the next build
1. Raise `FILE_CAP`, and mark in the file when it is reached.
2. Charging on the USB menu: handle state `0x6002`.
3. Trace: check the clock wrap and sort by it, since the last rows came out of order.
4. The `ca` column of the charger log holds no real state in live view (`ffff`, `f7ff`, `c6f5`). Fix or drop it.
5. The charging time limit, once Jesper has chosen it.
