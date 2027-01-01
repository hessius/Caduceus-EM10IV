#!/usr/bin/env python3
"""Prepare a writable, patched copy of om-emu under tmp/om-emu-e140/ (leaving refs/ read-only).

Applies port/scripts/emu_patches/om_emu_e140.patch which adds opt-in E140 safety checks:
  - STRICT_ALLOW.E140 (--strict on: image-store, cave-store, misaligned, unloaded-read)
  - Flash-copy E140 --loaded (S-STALERAM unloaded-gap poison + fetch guard)
  - E140 --sec-ready (sequential 1..9 static section-order + runtime READY watch)
  - OM_POISON_RAM=1 (non-.bss RAM above 0x62795000 poisoned with 0xA5 at init)

Usage:
  python3 port/scripts/prepare_om_emu.py [--dest tmp/om-emu-e140] [--force]
"""
from __future__ import annotations

import argparse
import hashlib
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "refs" / "om-emu"
PATCH = ROOT / "port" / "scripts" / "emu_patches" / "om_emu_e140.patch"
DEFAULT_DEST = ROOT / "tmp" / "om-emu-e140"


def patch_hash() -> str:
    return hashlib.sha256(PATCH.read_bytes()).hexdigest()[:16]


def prepare(dest: Path = DEFAULT_DEST, force: bool = False) -> Path:
    if not (SRC / "emu" / "host" / "session.mjs").exists():
        raise RuntimeError(f"refs/om-emu not found at {SRC}")
    if not PATCH.exists():
        raise RuntimeError(f"om-emu patch not found at {PATCH}")
    stamp = dest / ".e140_patch_sha"
    want = patch_hash()
    if not force and stamp.exists() and stamp.read_text().strip() == want:
        return dest

    if dest.exists():
        shutil.rmtree(dest)
    (dest / "emu" / "checks").mkdir(parents=True, exist_ok=True)

    for rel in ("emu/src", "emu/host", "emu/bin", "emu/checks/lib"):
        shutil.copytree(SRC / rel, dest / rel)
    shutil.copy2(SRC / "emu" / "package.json", dest / "emu" / "package.json")

    src_real = SRC.resolve()
    for rel in ("fw", "unpacked", "BLOBS.md", "BLOBS.sha256", "emu/refs", "emu/scenarios"):
        target = src_real / rel
        if target.exists():
            (dest / rel).symlink_to(target)

    r = subprocess.run(
        ["patch", "-p1", "--batch", "--forward", "-i", str(PATCH)],
        cwd=dest,
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        raise RuntimeError(f"patch failed (rc={r.returncode}):\n{r.stdout}\n{r.stderr}")

    stamp.write_text(want + "\n")
    return dest


def main() -> int:
    ap = argparse.ArgumentParser(description="Prepare patched om-emu copy in tmp/om-emu-e140")
    ap.add_argument("--dest", type=Path, default=DEFAULT_DEST)
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    dest = prepare(args.dest, force=args.force)
    print(str(dest.resolve()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
