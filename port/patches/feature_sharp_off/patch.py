"""#38 Tier 0: Sharpness Off for Caduceus looks (build flag --sharp-off).

Every Caduceus look rides an ART slot, and ART job keys fall into the default sharpening class
(base index 5 -> full gain at Sharpness 0). This module forces Sharpness -5 in the stills capture
snapshot whenever a look is active, which drives the stock gain helper to index 0 = zero gain.
Unassigned ART slots, other picture modes and live view are stock. See port/docs/tier0_sharp_shading.md.
"""
from pathlib import Path

CODE_AT = 0x6122AE00          # Sec 6 extension, free in every full-ux/full-art build (0x6122a0c4..0x6122b000)
CODE_LIMIT = 0x6122AF00

SITE = 0x602B6F86             # call prop_getter,[d2,d3],12 (Sharpness 0x8119 -> capture+24002)
SITE_STOCK = "dde979daffc00c"
RESUME = 0x602B6F8D           # mov d3,a0; movhu d0,(24002,a0)
PROP_GETTER = 0x6005E96F
# Context that must surround the site (verifies key and destination, not just the call bytes).
CTX_BEFORE = (0x602B6F80, "fccc19810000")   # mov 0x8119,d0
CTX_AFTER = (0x602B6F8D, "f1ecfa70c25d")    # mov d3,a0; movhu d0,(24002,a0)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    base = int(cfg["stock"]["main_base"], 16)
    assemble_asm = helpers["assemble_asm"]

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n]).hex()

    if stock(SITE, 7) != SITE_STOCK:
        raise RuntimeError("feature_sharp_off: capture getter call not stock")
    for a, h in (CTX_BEFORE, CTX_AFTER):
        if stock(a, len(h) // 2) != h:
            raise RuntimeError(f"feature_sharp_off: site context at {a:#x} not stock")

    resolve = helpers.get("symbols", {}).get("resolve_look")
    if not resolve:
        raise RuntimeError("feature_sharp_off requires feature_caduceus (missing resolve_look symbol)")
    syms = {"E140_PROP_GETTER": PROP_GETTER, "E140_RESOLVE_LOOK": resolve, "E140_SHARP_RESUME": RESUME}
    src = (Path(__file__).resolve().parent / "sharp_off.s").read_text()
    blob, out = assemble_asm(src, CODE_AT, syms, audit=True)
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(f"feature_sharp_off overflowed {CODE_AT:#x}..{CODE_LIMIT:#x}: {len(blob)} B")
    if stock(CODE_AT, len(blob)) != "ff" * len(blob):
        raise RuntimeError("feature_sharp_off: code range is not erased flash")

    jmp, _ = assemble_asm(".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n", SITE, {"tgt": out["sh_get"]},
                          audit=False)
    if len(jmp) != 5:
        raise RuntimeError(f"feature_sharp_off: expected a 5-B jmp, got {len(jmp)}")
    edits = [
        {"kind": "0x100", "addr": f"0x{CODE_AT:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
         "why": f"feature_sharp_off sh_get in Sec 6 ext ({len(blob)} B): Sharpness -5 when a Caduceus look is active"},
        {"kind": "0x100", "addr": f"0x{SITE:08x}", "expect": SITE_STOCK, "new": (jmp + b"\xcb\xcb").hex(),
         "why": "stills capture Sharpness getter 0x602b6f86 -> feature_sharp_off sh_get"},
    ]
    return {"name": "feature_sharp_off", "edits": edits, "allowlisted_sites": [(SITE, SITE + 7)],
            "symbols": {k: hex(v) for k, v in out.items()}}
