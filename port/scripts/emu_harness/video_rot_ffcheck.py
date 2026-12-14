#!/usr/bin/env python3
"""#125 matrix-direction check (emulator-only input, offline): write the video tkhd matrix bytes that the
emulated E140 serialiser produced (3840x2160, latch 1/3/6/8) into a scratch QuickTime clip, then check that
ffprobe reports rotation 0/180/-90/+90 and that ffmpeg's upright frame equals the stored frame put through
PIL's EXIF transpose for the same Orientation code (RMS small; the opposite direction is far off).

usage: video_rot_ffcheck.py '{"1": "<36 B hex>", "3": ..., "6": ..., "8": ...}' SCRATCH_DIR
exit 0 pass, 1 fail, 3 skipped (ffmpeg/ffprobe/PIL missing)
"""
from __future__ import annotations

import io
import json
import shutil
import struct
import subprocess
import sys
from pathlib import Path


def main() -> int:
    seen = {int(k): bytes.fromhex(v) for k, v in json.loads(sys.argv[1]).items()}
    scratch = Path(sys.argv[2])
    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        print("ffmpeg/ffprobe not installed")
        return 3
    try:
        import numpy as np
        from PIL import Image, ImageOps
    except ImportError:
        print("PIL/numpy not installed")
        return 3
    W, H = 3840, 2160
    base = scratch / "rot_base.mov"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc2=size={W}x{H}:rate=1",
                    "-frames:v", "1", "-c:v", "mjpeg", "-q:v", "3", "-f", "mov", str(base)], check=True)
    data = bytearray(base.read_bytes())
    i = data.find(b"tkhd")
    if i < 0 or data[i + 4] != 0:
        print("no version-0 tkhd in the scratch clip")
        return 1
    mat_off = i - 4 + 48                      # box start + 48 (version 0 layout)
    if struct.unpack(">II", data[mat_off + 36:mat_off + 44]) != (W << 16, H << 16):
        print("scratch tkhd width/height not where expected")
        return 1
    if bytes(data[mat_off:mat_off + 36]) != seen[1]:
        print(f"emulator identity {seen[1].hex()} != ffmpeg's own identity {bytes(data[mat_off:mat_off + 36]).hex()}")
        return 1

    def frame(p):
        png = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"],
                             capture_output=True, check=True).stdout
        return Image.open(io.BytesIO(png)).convert("L").reduce(8)

    def rms(a, b):
        x, y = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
        return float(np.sqrt(((x - y) ** 2).mean()))

    ref = frame(base)
    rows, bad = {}, []
    for code, want in ((1, 0), (6, -90), (8, 90), (3, 180)):
        p = scratch / f"rot_{code}.mov"
        d = bytearray(data)
        d[mat_off:mat_off + 36] = seen[code]
        p.write_bytes(d)
        j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_streams", "-of", "json", str(p)],
                                      capture_output=True, text=True, check=True).stdout)
        st = j["streams"][0]
        rot = next((x.get("rotation") for x in st.get("side_data_list", []) if "rotation" in x), 0) or 0
        got = frame(p)
        buf = io.BytesIO()
        ex = Image.Exif()
        ex[274] = code
        ref.save(buf, "JPEG", quality=98, exif=ex)
        buf.seek(0)
        up = ImageOps.exif_transpose(Image.open(buf)).convert("L")
        e = rms(got, up) if got.size == up.size else 1e9
        opp = rms(got, up.transpose(Image.ROTATE_180)) if got.size == up.size else 0
        rows[code] = dict(ffprobe=rot, frame=got.size, rms=round(e, 2), rms_opposite=round(opp, 2))
        rot_ok = abs(rot) == 180 if code == 3 else rot == want
        if not rot_ok or e > 4 or (code != 1 and opp < 10):
            bad.append((code, rows[code]))
        p.unlink()
    base.unlink()
    print(f"ffprobe/ffmpeg: {json.dumps(rows)}")
    if bad:
        print(f"FAIL {bad}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
