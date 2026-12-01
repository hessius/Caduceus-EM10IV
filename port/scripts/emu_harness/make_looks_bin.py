#!/usr/bin/env python3
"""Generate and validate Caduceus Control Panel-compatible EP7B v3/v4 LOOKS.BIN files for E140.

Matches refs/caduceus-ep7/tools/ep7_looks_bin.py and docs/LOOK_FORMAT_V4.md:
- 64-byte header:
    +0..4   'EP7B' (0x42375045 LE)
    +4..6   u16 version (3 or 4)
    +6..8   u16 hdr_len (64)
    +8..12  u32 fw_build (1100 for v1.1)
    +12..16 u32 payload (= 64 * n)
    +16..20 u32 crc32 (zlib CRC-32 over buf[0..16] + buf[20..64 + 64*n])
    +20..24 4-byte SHA prefix of decoded E140 main binary (5f2bfb36)
    +24..26 u16 n (1..32)
    +26..28 u16 rec_len (64)
    +28..32 u32 layout_crc (0)
    +32..36 u32 ext_crc (v4: zlib CRC-32 of extension block; v3: 0)
    +36..38 u16 ext_len (v4: 16; v3: 0)
    +38..64 zero padding
- Each 64-byte look record:
    +0..11  12 x s8 Hue offsets (-128..127 -> scaled in color_builder)
    +12..23 12 x s8 Saturation offsets (used for HSL stage)
    +24..31 8 bytes misc/tone-adj metadata (0)
    +32     u8 tone_flag (0 = off, 1 = on)
    +33..37 s8 blacks, whites, highlights, midtones, shadows
    +38..44 u8 sat_nibbles / marker
    +45     u8 class (0 colour, 1 mono)
    +46     u8 slot_mask (1 colour, 2 mono, 3 both)
    +47     u8 bloom_tint (0..4)
    +48..63 ASCII name (NUL-padded, max 15 chars + NUL)
- Optional v4 16-byte extension record (when version == 4):
    +0      u8 curve (0 = camera stock, 1..7 = CURVES index + 1)
    +1..6   6 x s8 matrix [m01, m02, m10, m12, m20, m21] in 1/128 units (-64..64)
    +7..15  0
"""
import argparse
import json
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MAGIC = b"EP7B"
E140_SHA_PREFIX = bytes.fromhex("5f2bfb36")  # first 4 bytes of decoded 0x100 SHA-256
FW_BUILD = 1100
CURVES = ("standard", "auto", "pale", "light", "pop", "flat", "log")


def pack_look_record(spec: dict) -> bytes:
    rec = bytearray(64)
    hue = spec.get("hue", [0] * 12)
    sat = spec.get("sat", [0] * 12)
    assert len(hue) == 12 and len(sat) == 12
    rec[0:12] = struct.pack("<12b", *hue)
    rec[12:24] = struct.pack("<12b", *sat)
    tone = spec.get("tone")
    if tone:
        rec[32] = 1
        rec[33] = int(tone.get("blacks", 0)) & 0xFF
        rec[34] = int(tone.get("whites", 0)) & 0xFF
        rec[35] = int(tone.get("highlights", 0)) & 0xFF
        rec[36] = int(tone.get("midtones", 0)) & 0xFF
        rec[37] = int(tone.get("shadows", 0)) & 0xFF
    rec[45] = int(spec.get("class", 0))
    rec[46] = int(spec.get("slot_mask", 1))
    rec[47] = int(spec.get("bloom_tint", 0))
    name_b = spec["name"].encode("ascii")[:15]
    rec[48 : 48 + len(name_b)] = name_b
    return bytes(rec)


def pack_ext_record(spec: dict) -> bytes:
    e = bytearray(16)
    curve = spec.get("curve")
    if curve:
        e[0] = CURVES.index(curve) + 1
    mat = spec.get("matrix")
    if mat:
        assert len(mat) == 6
        e[1:7] = struct.pack("<6b", *mat)
    return bytes(e)


def build_looks_bin(looks: list[dict], force_v4: bool = False) -> bytes:
    n = len(looks)
    assert 1 <= n <= 32
    use_v4 = force_v4 or any(l.get("curve") or l.get("matrix") for l in looks)
    recs = b"".join(pack_look_record(l) for l in looks)
    ext = b"".join(pack_ext_record(l) for l in looks) if use_v4 else b""
    ext_crc = (zlib.crc32(ext) & 0xFFFFFFFF) if use_v4 else 0
    ver = 4 if use_v4 else 3
    ext_len = 16 if use_v4 else 0

    hdr0 = (
        MAGIC
        + struct.pack("<HHIII", ver, 64, FW_BUILD, 64 * n, 0)
        + E140_SHA_PREFIX
        + struct.pack("<HHIIH", n, 64, 0, ext_crc, ext_len)
    )
    hdr0 += bytes(64 - len(hdr0))
    v3_part = bytearray(hdr0 + recs)
    crc = zlib.crc32(v3_part[:16] + v3_part[20:]) & 0xFFFFFFFF
    struct.pack_into("<I", v3_part, 16, crc)
    return bytes(v3_part) + ext


DIAGNOSTIC_LOOKS = [
    {
        "name": "Portra Warm",
        "hue": [4, 2, -2, -3, -2, 0, 2, 3, 2, 1, 2, 3],
        "sat": [12, 16, 10, -8, -14, -10, -6, 6, 8, 10, 12, 10],
        "tone": {"blacks": 2, "whites": -1, "highlights": -3, "midtones": 2, "shadows": 3},
        "matrix": [6, -10, 4, -6, -8, 4],
        "curve": "standard",
    },
    {
        "name": "Velvia Pop",
        "hue": [0, 2, 0, -4, -6, -4, 0, 4, 6, 4, 2, 0],
        "sat": [28, 32, 24, 26, 20, 14, 18, 28, 34, 26, 24, 26],
        "tone": {"blacks": -2, "whites": 2, "highlights": 3, "midtones": 1, "shadows": -4},
        "matrix": [-12, -6, -8, -6, -6, -10],
        "curve": "pop",
    },
    {
        "name": "Classic Chrome",
        "hue": [6, 4, -4, -8, -6, -2, 4, 6, 4, 0, -2, 4],
        "sat": [-10, -14, -22, -26, -20, -18, -16, -24, -18, -14, -12, -10],
        "tone": {"blacks": 3, "whites": -2, "highlights": -2, "midtones": 0, "shadows": 4},
        "matrix": [14, 10, 10, 8, 10, 12],
        "curve": "standard",
    },
    {
        "name": "Diag Shift",
        "hue": [30, -30, 25, -25, 20, -20, 15, -15, 10, -10, 5, -5],
        "sat": [40, 40, -40, -40, 40, 40, -40, -40, 40, 40, -40, -40],
        "tone": {"blacks": 4, "whites": -4, "highlights": -5, "midtones": 5, "shadows": 5},
        "matrix": [32, -32, -16, 16, 24, -24],
        "curve": "flat",
    },
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=ROOT / "sdcard_staging/EM10MOD/LOOKS.BIN")
    ap.add_argument("--v3", action="store_true", help="Emit v3 instead of v4")
    ap.add_argument("--fixtures-dir", type=Path, help="Also emit SD edge-case test fixtures")
    args = ap.parse_args()

    looks = DIAGNOSTIC_LOOKS
    if args.v3:
        looks = [{k: v for k, v in l.items() if k not in ("matrix", "curve")} for l in DIAGNOSTIC_LOOKS]
    blob = build_looks_bin(looks, force_v4=not args.v3)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(blob)
    print(f"Wrote {args.out} ({len(blob)} B, {len(looks)} looks, v{struct.unpack_from('<H', blob, 4)[0]})")

    if args.fixtures_dir:
        d = args.fixtures_dir
        d.mkdir(parents=True, exist_ok=True)
        v3_looks = [{k: v for k, v in l.items() if k not in ("matrix", "curve")} for l in DIAGNOSTIC_LOOKS]
        (d / "valid_v3.bin").write_bytes(build_looks_bin(v3_looks, force_v4=False))
        (d / "valid_v4.bin").write_bytes(build_looks_bin(DIAGNOSTIC_LOOKS, force_v4=True))
        (d / "empty.bin").write_bytes(b"")
        (d / "truncated.bin").write_bytes(blob[:80])
        bad_magic = bytearray(blob)
        bad_magic[:4] = b"BAD!"
        (d / "bad_magic.bin").write_bytes(bytes(bad_magic))
        bad_crc = bytearray(blob)
        bad_crc[16] ^= 0xFF
        (d / "bad_crc.bin").write_bytes(bytes(bad_crc))
        bad_n = bytearray(blob)
        struct.pack_into("<H", bad_n, 24, 99)
        (d / "bad_count.bin").write_bytes(bytes(bad_n))
        print(f"Wrote fixtures to {d}")


if __name__ == "__main__":
    main()
