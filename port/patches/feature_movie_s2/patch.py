"""#156: the shutter button (S2) starts/stops recording in Video mode (3 x 1 B + 3 x 2 B in place, Sec 6).

Uses the dormant stock option sid 789 "Shutter Function" with its meaning inverted: the three ctrlRelease registration
functions test `sid 789 == 1`; their `bne` becomes `beq`, so the stored stock default 0 = On (S2 is the movie trigger
in Video mode) and 1 = Off (stock REC trigger). No stored setting changes. feature_btn_fn shows sid 789 as a row of
Button Function (labels swapped to match) when both modules are selected; without it the option stays On. Stock's 789 branch also clears
key_1st (S1 = 2); v0.5.2-test1 showed on the camera that half-press then does not focus. The second set of sites
keeps key_1st = 2, so Video mode registers (2, 0, 3) instead of (0, 0, 3): S1 half-press AF as with the stock
REC trigger (2, 3, 11). ctrlRelease 0x607895d1 only requires the three keys to be distinct or 0 (else 0xf0000016).
The movie-mode test in front and the sid 15211 guard stay, so P/A/S/M keep the stock registration (2, 3, 11).
Camera behaviour untested (om-emu cannot record video); see docs v0.5.2_rec_delete_actions.md A.
"""
from __future__ import annotations

SITES = ((0x60CCE3FF, "c911", "c811"), (0x60CCEA1A, "c911", "c811"), (0x60CCEC10, "c910", "c810"))   # bne -> beq
# key_1st = 0 inside the 789 branch: `mov d0,(16,sp)` / `mov d0,(20,sp)` / `mov d0,a2` (d0 = 0 there) -> nop nop
KEEP_S1 = ((0x60CCE40A, "4210"), (0x60CCEA25, "4214"), (0x60CCEC1B, "f1e2"))


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    edits, allow = [], []
    for addr, stock, new in SITES:
        if main_dec[addr - base:addr - base + 2] != bytes.fromhex(stock):
            raise RuntimeError(f"feature_movie_s2: stock bytes at 0x{addr:08x} are not {stock}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock, "new": new,
                      "why": "#156 Video mode: sid 789 (Shutter Function) inverted, stored 0 = S2 is the movie trigger"})
        allow.append((addr, addr + 2))
    for addr, stock in KEEP_S1:
        if main_dec[addr - base:addr - base + 2] != bytes.fromhex(stock):
            raise RuntimeError(f"feature_movie_s2: stock bytes at 0x{addr:08x} are not {stock}")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock, "new": "cbcb",
                      "why": "#156 Video mode: keep key_1st = S1 (half-press AF) in the Shutter Function registration"})
        allow.append((addr, addr + 2))
    return {"name": "feature_movie_s2", "edits": edits, "allowlisted_sites": allow}
