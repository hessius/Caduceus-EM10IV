#!/usr/bin/env python3
"""Make the card files for the v0.5.4 camera checklist (port/docs/v0.5.4_camera_checklist.md).

Writes <out>/EM10MOD/ (test looks, their curves and the three empty switch files). Needs only Python 3.9.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE / "emu_harness")]
from make_looks_bin import build_curves_bin, build_looks_bin  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, required=True)
    out = ap.parse_args().out
    looks = json.loads((HERE.parent / "tests/camera/v054_looks.json").read_text())["looks"]
    mod = out / "EM10MOD"
    mod.mkdir(parents=True, exist_ok=True)
    (mod / "LOOKS.BIN").write_bytes(build_looks_bin(looks, force_v4=True))
    (mod / "CURVES.BIN").write_bytes(build_curves_bin(looks))
    for name in ("DEBUG.TXT", "TRACE.TXT", "SELFTEST.TXT"):
        (mod / name).write_bytes(b"")
    print(f"wrote {mod}")


if __name__ == "__main__":
    main()
