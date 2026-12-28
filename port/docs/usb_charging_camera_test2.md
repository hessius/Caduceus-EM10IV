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
