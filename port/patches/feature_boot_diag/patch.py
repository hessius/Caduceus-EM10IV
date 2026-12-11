"""Boot-loop diagnostic (#114): capture the LV-init resource-acquisition failure.

Hooks the two `call 0x60051143` sites in 0x6018c900 (the 826/836 panic paths),
records the return code + error ID in free extension RAM (0x61227620/0x61227624),
then continues. feature_sd_loader's debug_log dumps them into CADLOG.TXT.
"""
from pathlib import Path

DIAG_AT = 0x6055B6AC          # Sec 2 tail (free in full-art, no base_curve)
DIAG_LIMIT = 0x6055B750


def _jmp_pad(assemble_asm, site: int, target: int, length: int) -> bytes:
    blob, _ = assemble_asm(
        ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n",
        site, {"tgt": target}, audit=False,
    )
    if len(blob) != 5:
        raise RuntimeError(f"Expected 5-byte jmp at 0x{site:08x}, got {len(blob)} B")
    if length < 5:
        raise RuntimeError(f"Hook length {length} < 5 at 0x{site:08x}")
    return blob + (b"\xcb" * (length - 5))


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_multi_asm = helpers["assemble_multi_asm"]
    src = (Path(__file__).resolve().parent / "diag.s").read_text()
    regions = {".diag": (DIAG_AT, DIAG_LIMIT)}
    blobs, out = assemble_multi_asm(src, regions, {}, audit=False)
    blob = blobs[".diag"]
    if DIAG_AT + len(blob) > DIAG_LIMIT:
        raise RuntimeError(f"feature_boot_diag overflow: {len(blob)} B > {DIAG_LIMIT - DIAG_AT}")

    edits = [{
        "kind": "0x100",
        "addr": f"0x{DIAG_AT:08x}",
        "expect": "ff" * len(blob),
        "new": blob.hex(),
        "why": f"feature_boot_diag .diag ({len(blob)}/{DIAG_LIMIT - DIAG_AT} B)",
    }]

    allowlisted = []
    for hk_name, sym in (("boot_diag_826", "diag_826"), ("boot_diag_836", "diag_836")):
        hk = cfg["hooks"][hk_name]
        site = int(hk["site"], 16)
        length = int(hk["length"])
        new = _jmp_pad(helpers["assemble_asm"], site, out[sym], length)
        edits.append({
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": new.hex(),
            "why": f"hook {sym} (0x60051143 call) -> capture return code",
        })
        allowlisted.append((site, site + length))

    return {
        "name": "feature_boot_diag",
        "edits": edits,
        "allowlisted_sites": allowlisted,
    }
