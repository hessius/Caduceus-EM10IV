#!/usr/bin/env python3
"""Generate and validate Caduceus Control Panel-compatible EP7B v3/v4 LOOKS.BIN files for E140.

Matches refs/caduceus-ep7/tools/ep7_looks_bin.py, refs/caduceus-ep7/docs/LOOK_FORMAT_V4.md,
and refs/caduceus-em1ii/patches/omdem1mk2/sd_loader/make_looks_bin.py:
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
- Each 64-byte look record (canonical lookRecord):
    +0..11  12 x s8 Hue offsets (-7..7 / -15..15, UI sector order)
    +12..23 12 x s8 Lightness offsets (-7..7 / -15..15, UI sector order)
    +24     u8 grain
    +25..27 wb_flags, wb_ab, wb_gm
    +28..29 effect_id, effect_strength
    +30     s8 vignette
    +31     u8 flags (bit 0 = render colour, bit 1 = H/L enabled; bits 4..7 = sharpness + 6, 0 = none: E140 --look-sharp
            firmware only, the Control Panel refuses such a file)
    +32     u8 tone_flag (0 = off, 1 = on)
    If tone_flag == 1:
      +33..37 s8 blacks (-5..5), whites (-5..5), highlights (-7..7), midtones (-7..7), shadows (-7..7)
      +38..43 12 x s4 Saturation nibbles (-5..5, low nibble even k, high nibble odd k)
      +44     u8 sat_mark (1 = nibble saturation valid)
    Else (tone_flag == 0):
      +33..44 12 x s8 Saturation offsets (-5..5, UI/request+1816 order)
    +45     u8 class (0 colour, 1 mono)
    +46     u8 slot_mask (1 colour, 2 mono, 3 both)
    +47     u8 bloom_tint (0..4)
    +48..63 ASCII name (NUL-padded, max 15 chars + NUL)
- Optional v4 16-byte extension record (when version == 4):
    +0      u8 curve (0 = camera stock, 1..7 = CURVES index + 1)
    +1..6   6 x s8 matrix [m01, m02, m10, m12, m20, m21] in 1/128 units (-64..64)
    +7..8   split tone
    +9      0
    +10     u8 matrixScale (0 = 1/128, 1 = 1/64, 2 = 1/32; --mix-scale firmware only)
    +11     u8 WB mode (0 none, 1..9 = WB_MODES index + 1; --look-wb firmware only)
    +12     u8 Kelvin / 100 (custom only)
    +13..14 2 x s8 A-B / G-M shift
    +15     0

Extension byte +15 (--look-iso firmware only, port/docs/v0.5.4_look_iso.md): look key "iso", 100 (LOW) or 200..25600;
0 = none.

Curves (--look-curves firmware only, port/docs/v0.5.4_look_curves.md section 4): look key
"rgb": {"r": [5], "g": [5], "b": [5]} (-7..7, a missing channel is 0). Not part of LOOKS.BIN: build_curves_bin writes
EM10MOD/CURVES.BIN ('E14C', u16 version 1, u16 n, u32 CRC of the records, u32 0, then 8 B per look: 15 signed
nibbles, low first).
"""
from __future__ import annotations

import argparse
import json
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MAGIC = b"EP7B"
E140_SHA_PREFIX = bytes.fromhex("5f2bfb36")  # first 4 bytes of decoded 0x100 SHA-256
FW_BUILD = 1100
CURVES = ("standard", "auto", "pale", "light", "pop", "flat", "log")
WB_MODES = ("shift", "auto", "sunny", "shade", "cloudy", "incandescent", "fluorescent", "flash", "custom")


def pack_look_record(spec: dict) -> bytes:
    rec = bytearray(64)
    hue = spec.get("hue", [0] * 12)
    light = spec.get("light", [0] * 12)
    sat = spec.get("sat", [0] * 12)
    assert len(hue) == 12 and len(light) == 12 and len(sat) == 12
    for v in hue:
        assert -15 <= v <= 15, f"hue out of range: {v}"
    for v in light:
        assert -15 <= v <= 15, f"light out of range: {v}"
    for v in sat:
        assert -5 <= v <= 5, f"sat out of range: {v}"

    rec[0:12] = struct.pack("<12b", *hue)
    rec[12:24] = struct.pack("<12b", *light)
    grain = int(spec.get("grain", 0))
    assert 0 <= grain <= 6, f"grain / NR byte out of range: {grain}"  # #146: +24 doubles as the per-look Noise Filter (0 Camera, 1 Low, 2..5 Off, 6 Std)
    rec[24] = grain
    effect_id = int(spec.get("effect_id", 0))
    assert 0 <= effect_id <= 3, f"effect_id out of range: {effect_id}"
    rec[28] = effect_id
    effect_strength = int(spec.get("effect_strength", 0))
    assert 0 <= effect_strength <= 5, f"effect_strength out of range: {effect_strength}"
    rec[29] = effect_strength
    flags = spec.get("flags")
    if flags is None:
        flags = 2 if (any(hue) or any(light)) else 0
    rec[31] = int(flags) & 0xFF
    sharp = spec.get("sharpness")
    if sharp is not None:   # look key "sharpness": the camera's numbers, 0 = its normal; absent = unsharpened as before
        assert -5 <= sharp <= 2, f"sharpness out of range: {sharp}"
        rec[31] = (rec[31] & 0x0F) | (int(sharp) + 6) << 4

    tone = spec.get("tone")
    if tone:
        rec[32] = 1
        rec[33] = int(tone.get("blacks", 0)) & 0xFF
        rec[34] = int(tone.get("whites", 0)) & 0xFF
        rec[35] = int(tone.get("highlights", 0)) & 0xFF
        rec[36] = int(tone.get("midtones", 0)) & 0xFF
        rec[37] = int(tone.get("shadows", 0)) & 0xFF
        for i, v in enumerate(sat):
            rec[38 + (i // 2)] |= (int(v) & 0xF) << (4 * (i & 1))
        rec[44] = 1
    else:
        rec[32] = 0
        rec[33:45] = struct.pack("<12b", *sat)

    rec[45] = int(spec.get("class", 0))
    rec[46] = int(spec.get("slot_mask", 1))
    bloom_tint = int(spec.get("bloom_tint", 0))
    assert 0 <= bloom_tint <= 4, f"bloom_tint out of range: {bloom_tint}"
    rec[47] = bloom_tint
    name_b = spec["name"].encode("ascii")[:15]
    rec[48 : 48 + len(name_b)] = name_b
    return bytes(rec)


def pack_split_field(color: int, strength: int) -> int:
    """Encode one split-tone field (upstream v0.32: low nibble colour 0..11,
    high nibble strength s4 -5..5; 0 or out-of-range = off)."""
    if not (0 <= color < 12) or not (-5 <= strength <= 5) or strength == 0:
        return 0
    nib = strength if strength > 0 else strength + 16  # +5 -> 5, -5 -> 11
    return ((nib & 0xF) << 4) | (color & 0xF)


def mix_bytes(spec: dict) -> tuple[int, list[int]]:
    """(matrixScale, 6 x s8) for a matrix given in 1/128 units (port/docs/v0.5.2_mix_range.md).

    Smallest scale that fits: 0 within +-64 (byte-identical to the v4 format), 1 (1/64) within +-128, 2 (1/32)
    within +-256. `matrix_scale` in the spec forces a larger one. Scale > 0 needs firmware built with --mix-scale
    (older E140 firmware applies it at half / quarter strength)."""
    mat = list(spec["matrix"])
    assert len(mat) == 6
    peak = max(abs(v) for v in mat)
    assert peak <= 256, f"matrix out of range: {mat}"
    need = 0 if peak <= 64 else 1 if peak <= 128 else 2
    s = int(spec.get("matrix_scale", need))
    assert need <= s <= 2, f"matrix_scale {s} cannot hold {mat}"
    # round half away from zero
    return s, [(1 if v >= 0 else -1) * ((abs(int(v)) + ((1 << s) >> 1)) >> s) for v in mat]


ISO_VALUES = (100, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400,
              8000, 10000, 12800, 16000, 20000, 25600)   # the camera's list without Auto


def pack_ext_record(spec: dict) -> bytes:
    e = bytearray(16)
    curve = spec.get("curve")
    if curve:
        e[0] = CURVES.index(curve) + 1
    mat = spec.get("matrix")
    if mat:
        e[10], scaled = mix_bytes(spec)
        e[1:7] = struct.pack("<6b", *scaled)
    split = spec.get("split")
    if split:
        e[7] = pack_split_field(int(split.get("sh_color", 0)), int(split.get("sh", 0)))
        e[8] = pack_split_field(int(split.get("hl_color", 0)), int(split.get("hl", 0)))
    wb = spec.get("wb")
    if wb:   # --look-wb (port/docs/v0.5.4_look_wb.md): mode, Kelvin / 100, A-B, G-M
        mode = wb.get("mode", "shift")
        e[11] = WB_MODES.index(mode) + 1 if isinstance(mode, str) else int(mode)
        if "kelvin" in wb:
            e[12] = int(wb["kelvin"]) // 100
        e[13:15] = struct.pack("<2b", int(wb.get("ab", 0)), int(wb.get("gm", 0)))
    iso = spec.get("iso")
    if iso is not None:   # --look-iso (port/docs/v0.5.4_look_iso.md): index into the camera's ISO list, 0 = none
        if iso not in ISO_VALUES:
            raise ValueError(f"iso: {iso!r} is not one of {ISO_VALUES} (100 = LOW)")
        e[15] = ISO_VALUES.index(iso) + 1
    return bytes(e)


def pack_curve_record(spec: dict) -> bytes:
    rgb = spec.get("rgb") or {}
    if set(rgb) - {"r", "g", "b"}:
        raise ValueError(f"rgb: unknown channel(s) {sorted(set(rgb) - {'r', 'g', 'b'})}")
    vals = []
    for ch in "rgb":
        pts = rgb.get(ch) or [0] * 5
        if len(pts) != 5 or not all(isinstance(v, int) and -7 <= v <= 7 for v in pts):
            raise ValueError(f"rgb.{ch}: five integers -7..7 expected, got {pts!r}")
        vals += pts
    if any(vals) and spec.get("class") == 1:
        raise ValueError("rgb curves are not allowed on a mono look (class 1)")
    return sum((v & 15) << 4 * i for i, v in enumerate(vals)).to_bytes(8, "little")


def build_looks_bin(looks: list[dict], force_v4: bool = False) -> bytes:
    n = len(looks)
    assert 1 <= n <= 32
    use_v4 = force_v4 or any(l.get("curve") or l.get("matrix") or l.get("split") or l.get("wb")
                                        or l.get("iso") is not None for l in looks)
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


def build_curves_bin(looks: list[dict]) -> bytes:
    """EM10MOD/CURVES.BIN for --look-curves (port/docs/v0.5.4_look_curves.md section 4), b"" if no look has a curve."""
    cur = b"".join(pack_curve_record(l) for l in looks)
    if not any(cur):
        return b""
    return struct.pack("<4sHHII", b"E14C", 1, len(looks), zlib.crc32(cur) & 0xFFFFFFFF, 0) + cur


DIAGNOSTIC_LOOKS = [
    {
        "name": "Portra Warm",
        "hue": [4, 2, -2, -3, -2, 0, 2, 3, 2, 1, 2, 3],
        "light": [1, 2, 1, -1, -2, -1, 0, 1, 2, 1, 0, 1],
        "sat": [2, 3, 2, -1, -2, -2, -1, 1, 2, 2, 2, 2],
        "tone": {"blacks": 2, "whites": -1, "highlights": -3, "midtones": 2, "shadows": 3},
        "matrix": [6, -10, 4, -6, -8, 4],
        "curve": "standard",
    },
    {
        "name": "Velvia Pop",
        "hue": [0, 2, 0, -4, -6, -4, 0, 4, 6, 4, 2, 0],
        "light": [-2, -1, 0, 1, 2, 1, 0, -1, -2, -1, 0, -1],
        "sat": [4, 5, 4, 4, 3, 2, 3, 4, 5, 4, 4, 4],
        "tone": {"blacks": -2, "whites": 2, "highlights": 3, "midtones": 1, "shadows": -4},
        "matrix": [-12, -6, -8, -6, -6, -10],
        "curve": "pop",
    },
    {
        "name": "Classic Chrome",
        "hue": [6, 4, -4, -7, -6, -2, 4, 6, 4, 0, -2, 4],
        "light": [-1, -2, -3, -2, -1, 0, 1, -1, -2, -1, 0, 1],
        "sat": [-2, -3, -4, -5, -4, -3, -3, -4, -3, -3, -2, -2],
        "tone": {"blacks": 3, "whites": -2, "highlights": -2, "midtones": 0, "shadows": 4},
        "matrix": [14, 10, 10, 8, 10, 12],
        "curve": "standard",
    },
    {
        "name": "Diag Shift",
        "hue": [7, -7, 6, -6, 5, -5, 4, -4, 3, -3, 2, -2],
        "light": [-5, 5, -4, 4, -3, 3, -2, 2, -1, 1, 0, 0],
        "sat": [5, 5, -5, -5, 5, 5, -5, -5, 5, 5, -5, -5],
        "tone": {"blacks": 4, "whites": -4, "highlights": -5, "midtones": 5, "shadows": 5},
        "matrix": [32, -32, -16, 16, 24, -24],
        "curve": "flat",
    },
]


def _clamp(v: int, lo: int, hi: int) -> int:
    return max(lo, min(hi, v))


def make_multi_looks(n: int) -> list[dict]:
    """Deterministically synthesise `n` DISTINCT v4 looks from the 4 diagnostics.

    Used to prove Color Creator really indexes past look 3 (issue #22): every
    record has a unique name, hue/light/sat offsets, tone pair and matrix, so a
    firmware bug that always selects look 0 or stops at 4 is caught by the
    direct MN10300 verifier. Values stay inside the canonical format ranges.
    """
    if not 1 <= n <= 32:
        raise ValueError("looks must be 1..32")
    out = []
    for i in range(n):
        src = DIAGNOSTIC_LOOKS[i % len(DIAGNOSTIC_LOOKS)]
        hue = [_clamp(v + ((i * 5 + k * 3) % 11) - 5, -15, 15) for k, v in enumerate(src["hue"])]
        light = [_clamp(v + ((i * 3 + k * 7) % 9) - 4, -15, 15) for k, v in enumerate(src["light"])]
        sat = [_clamp(v + ((i + k) % 5) - 2, -5, 5) for k, v in enumerate(src["sat"])]
        tone = dict(src["tone"])
        tone["blacks"] = _clamp(tone["blacks"] + (i % 7) - 3, -5, 5)
        tone["whites"] = _clamp(tone["whites"] + ((i * 2) % 7) - 3, -5, 5)
        tone["highlights"] = _clamp(tone["highlights"] + (i % 5) - 2, -7, 7)
        tone["midtones"] = _clamp(tone["midtones"] + ((i * 3) % 5) - 2, -7, 7)
        tone["shadows"] = _clamp(tone["shadows"] + ((i * 4) % 5) - 2, -7, 7)
        matrix = [_clamp(v + ((i * 7 + j * 3) % 17) - 8, -64, 64) for j, v in enumerate(src["matrix"])]
        out.append(
            {
                "name": f"Synthetic {i:02d}",
                "hue": hue,
                "light": light,
                "sat": sat,
                "tone": tone,
                "matrix": matrix,
                "curve": CURVES[i % len(CURVES)],
            }
        )
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=ROOT / "camera_test/EM10MOD/LOOKS.BIN")
    ap.add_argument("--v3", action="store_true", help="Emit v3 instead of v4")
    ap.add_argument(
        "--looks",
        type=int,
        default=0,
        metavar="N",
        help="Synthesise N distinct looks (1..32) instead of the 4 diagnostic looks",
    )
    ap.add_argument("--json", type=Path, help="Build from a JSON list of look specs (e.g. port/looks/probe_mix_scale.json)")
    ap.add_argument("--fixtures-dir", type=Path, help="Also emit SD edge-case test fixtures")
    args = ap.parse_args()

    if args.json:
        looks = json.loads(args.json.read_text())["looks"]
    elif args.looks:
        looks = make_multi_looks(args.looks)
    else:
        looks = DIAGNOSTIC_LOOKS
    if args.v3:
        looks = [{k: v for k, v in l.items() if k not in ("matrix", "curve")} for l in looks]
    blob = build_looks_bin(looks, force_v4=not args.v3)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(blob)
    print(f"Wrote {args.out} ({len(blob)} B, {len(looks)} looks, v{struct.unpack_from('<H', blob, 4)[0]})")
    curves, curves_path = build_curves_bin(looks), args.out.with_name("CURVES.BIN")
    if curves:
        curves_path.write_bytes(curves)
        print(f"Wrote {curves_path} ({len(curves)} B)")
    elif curves_path.exists():
        print(f"warning: {curves_path} is left from an earlier run and no look here has a curve; remove it from the card")

    if args.fixtures_dir:
        d = args.fixtures_dir
        d.mkdir(parents=True, exist_ok=True)
        v3_looks = [{k: v for k, v in l.items() if k not in ("matrix", "curve")} for l in DIAGNOSTIC_LOOKS]
        v3_notone_looks = [
            {k: v for k, v in l.items() if k not in ("matrix", "curve", "tone")}
            for l in DIAGNOSTIC_LOOKS
        ]
        (d / "valid_v3.bin").write_bytes(build_looks_bin(v3_looks, force_v4=False))
        (d / "valid_v3_notone.bin").write_bytes(build_looks_bin(v3_notone_looks, force_v4=False))
        (d / "valid_v4.bin").write_bytes(build_looks_bin(DIAGNOSTIC_LOOKS, force_v4=True))
        # Multi-look packs (issue #22): prove Color Creator indexes past look 3.
        (d / "valid_v4_12.bin").write_bytes(build_looks_bin(make_multi_looks(12), force_v4=True))
        (d / "valid_v4_30.bin").write_bytes(build_looks_bin(make_multi_looks(30), force_v4=True))
        (d / "valid_v4_32.bin").write_bytes(build_looks_bin(make_multi_looks(32), force_v4=True))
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
