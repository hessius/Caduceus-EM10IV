"""#42 part: '_' in Setup -> Edit Filename (data-only, docs/v0.5.1_iso_filename.md; `analysis/guess` until camera-tested).

The 8 filename characters (sids 147..154, prop 0x9791) use 8 validator records (0x604d09e0 + n*0x14) that all point
to one byte list at 0x604cdbf6: ' ', '0'..'9', 'A'..'Z' (37 entries, count u16 at record +8). The byte after it,
0x604cdc1b, is alignment padding before the u16 list at 0x604cdc1c (no xref to it). Edit: padding -> '_' and the
eight counts 37 -> 38, so the picker offers '_' after 'Z'. DCF file names allow '_' (stock uses it for AdobeRGB).
"""
from __future__ import annotations

LIST_AT = 0x604CDBF6
US_AT = 0x604CDC1B
RECORDS = tuple(0x604D09E0 + n * 0x14 for n in range(8))


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)

    def rd(a: int, n: int) -> bytes:
        return main_dec[a - base:a - base + n]

    want = b" 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    if rd(LIST_AT, 37) != want or rd(US_AT, 1) != b"\x00":
        raise RuntimeError("feature_filename_us: stock filename character list mismatch")
    edits = [{"kind": "0x100", "addr": f"0x{US_AT:08x}", "expect": "00", "new": "5f",
              "why": "#42 Edit Filename: '_' after 'Z' in the character list (was alignment padding)"}]
    allow = [(US_AT, US_AT + 1)]
    for i, rec in enumerate(RECORDS):
        if rd(rec, 4) != LIST_AT.to_bytes(4, "little") or rd(rec + 8, 2) != b"\x25\x00":
            raise RuntimeError(f"feature_filename_us: validator record 0x{rec:08x} mismatch")
        edits.append({"kind": "0x100", "addr": f"0x{rec + 8:08x}", "expect": "2500", "new": "2600",
                      "why": f"#42 Edit Filename char {i} (sid {147 + i}) list count 37 -> 38"})
        allow.append((rec + 8, rec + 10))
    return {"name": "feature_filename_us", "edits": edits, "allowlisted_sites": allow}
