#!/usr/bin/env python3
"""Fail-safe test for the double-click launchers (#40).

Runs the platform launcher non-interactively against a FAKE stock file (zeros, never real
firmware) and asserts it refuses safely: non-zero exit, a clear mismatch message, and nothing
written to the output folder. Two fakes: wrong size, and right size with wrong SHA-256.
"""
from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STOCK_SIZE = 111_017_984


def launcher_cmd() -> list[str]:
    if sys.platform == "win32":
        return ["cmd", "/c", "call", str(ROOT / "Build Caduceus (Windows).bat")]
    if sys.platform == "darwin":
        return ["bash", str(ROOT / "Build Caduceus (Mac).command")]
    return ["bash", str(ROOT / "build-caduceus-linux.sh")]


def run_case(name: str, size: int, expect: str) -> list[str]:
    errors: list[str] = []
    with tempfile.TemporaryDirectory() as td:
        fake = Path(td) / "OLY_E_140_1100_0000_0000.BIN"
        with open(fake, "wb") as f:
            f.truncate(size)  # all zeros
        out = Path(td) / "out"
        env = dict(os.environ, CADUCEUS_NONINTERACTIVE="1")
        p = subprocess.run(launcher_cmd() + ["--stock", str(fake), "--out", str(out), "--yes"],
                           cwd=td, env=env, stdin=subprocess.DEVNULL, capture_output=True,
                           text=True, timeout=600)
        text = p.stdout + p.stderr
        print(f"--- {name}: exit {p.returncode}\n{text.strip()}\n")
        if p.returncode == 0:
            errors.append(f"{name}: launcher exited 0 on a fake stock file")
        if expect not in text:
            errors.append(f"{name}: expected message {expect!r} not found")
        if out.exists():
            errors.append(f"{name}: output folder was created: {sorted(x.name for x in out.rglob('*'))}")
        stray = [x for x in td_files(Path(td)) if x not in (fake.name, "out")]
        if stray:
            errors.append(f"{name}: unexpected files written: {stray}")
    return errors


def td_files(p: Path) -> list[str]:
    return [x.name for x in p.iterdir()]


def main() -> int:
    before = {p.name for p in ROOT.iterdir()}
    errors = run_case("wrong size", 1234, "stock size mismatch")
    errors += run_case("right size, wrong SHA-256", STOCK_SIZE, "SHA-256 mismatch")
    created = {p.name for p in ROOT.iterdir()} - before - {".venv"}
    if created:
        errors.append(f"launcher created files in the repo root: {sorted(created)}")
    if (ROOT / "SD card files").exists():
        errors.append("'SD card files' exists")
    if errors:
        print("launcher fail-safe test: FAIL", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1
    print(f"launcher fail-safe test: PASS ({sys.platform})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
