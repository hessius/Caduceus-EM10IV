#!/usr/bin/env python3
"""Fail-closed repository guard for public-release hygiene (#40).

Blocks tracked firmware/ROM/RAW artifacts, prohibited paths, and large opaque
blobs. Runs in CI on every push/PR, with a self-test so the guard itself cannot
silently stop working.

This does not inspect or hash stock firmware; it only rejects repository
content that must never be published.
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

PROHIBITED_SUFFIXES = {
    ".bin", ".rom", ".dump", ".elf", ".img", ".orf",
}
PROHIBITED_PATH_PARTS = (
    "firmware/",
    "refs/",
    "sdcard_staging/",
    "sd card files/",
)
MAX_BLOB_BYTES = 500_000
TEXT_SUFFIXES = {
    ".md", ".txt", ".json", ".py", ".mjs", ".js", ".ts", ".tsx", ".jsx",
    ".s", ".asm", ".c", ".h", ".html", ".css", ".yml", ".yaml", ".toml",
    ".gitignore", ".gitattributes", ".sh", ".command", ".bat", ".rs",
}


def _is_text_like(path: Path) -> bool:
    if path.suffix.lower() in TEXT_SUFFIXES or path.name in {".gitignore", ".gitattributes"}:
        return True
    try:
        chunk = path.read_bytes()[:8192]
    except OSError:
        return False
    return b"\x00" not in chunk


def check_file(path: Path, root: Path) -> list[str]:
    rel = path.relative_to(root).as_posix()
    low = rel.lower()
    problems: list[str] = []
    if path.suffix.lower() in PROHIBITED_SUFFIXES:
        problems.append(f"prohibited extension: {rel}")
    for part in PROHIBITED_PATH_PARTS:
        if low.startswith(part) or f"/{part}" in f"/{low}":
            problems.append(f"prohibited path: {rel}")
            break
    try:
        size = path.stat().st_size
    except OSError:
        return problems
    if size > MAX_BLOB_BYTES and not _is_text_like(path):
        problems.append(f"large opaque blob ({size:,} B): {rel}")
    return problems


def check_paths(paths: list[Path], root: Path) -> list[str]:
    problems: list[str] = []
    for path in paths:
        problems.extend(check_file(path, root))
    return problems


def git_tracked_files(root: Path) -> list[Path]:
    out = subprocess.check_output(["git", "ls-files", "-z"], cwd=root)
    return [root / p.decode() for p in out.split(b"\x00") if p]


def selftest() -> None:
    with tempfile.TemporaryDirectory() as td:
        root = Path(td)
        (root / "fake.BIN").write_bytes(b"OE" + b"\x00" * 64)
        (root / "shot.ORF").write_bytes(b"II*\x00" + b"\x00" * 64)
        (root / "dump.rom").write_bytes(b"\x00" * 64)
        (root / "big.zip").write_bytes(b"PK\x03\x04" + b"\x00" * (MAX_BLOB_BYTES + 1))
        (root / "notes.md").write_text("# ok\n")
        problems = check_paths(
            [root / "fake.BIN", root / "shot.ORF", root / "dump.rom", root / "big.zip", root / "notes.md"],
            root,
        )
        if not any("fake.BIN" in p for p in problems):
            raise AssertionError("guard missed .BIN")
        if not any("shot.ORF" in p for p in problems):
            raise AssertionError("guard missed .ORF")
        if not any("dump.rom" in p for p in problems):
            raise AssertionError("guard missed .rom")
        if not any("big.zip" in p for p in problems):
            raise AssertionError("guard missed large opaque blob")
        if any("notes.md" in p for p in problems):
            raise AssertionError("guard false-positived on notes.md")
    print("repository guard selftest: PASS")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("--root", type=Path, default=Path.cwd())
    args = ap.parse_args()
    if args.selftest:
        selftest()
        return 0
    paths = git_tracked_files(args.root)
    problems = check_paths(paths, args.root)
    if problems:
        print("repository guard: FAIL", file=sys.stderr)
        for p in problems:
            print(f"  - {p}", file=sys.stderr)
        return 1
    print(f"repository guard: PASS ({len(paths)} tracked files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
