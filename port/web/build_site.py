#!/usr/bin/env python3
"""Assemble the browser builder into a static folder (GitHub Pages or any web server).

  python3 port/web/build_site.py --out _site

The site holds our builder scripts, the committed release recipe and a copy of Pyodide (fetched from
the npm registry and checked against a pinned hash). It holds no Olympus firmware.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
import re
import shutil
import subprocess
import tarfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "port/web"
PYODIDE_VERSION = "314.0.8"
PYODIDE_URL = f"https://registry.npmjs.org/pyodide/-/pyodide-{PYODIDE_VERSION}.tgz"
PYODIDE_SHA512 = "74Wq1kXOC+CCEzAfxuRAO701nAcCMLjf8NrwvWpu8S41dVMXwXmLQ05dYB+F4e46AdnGo0oq7YHSVUpHsoarLQ=="
PYODIDE_FILES = ("pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json")
SCRIPTS = ("caduceus_install.py", "build_em10iv.py", "module_layout.py", "section_gate.py",
           "make_starter_looks.py", "emu_harness/make_looks_bin.py")


def release_tag() -> str:
    text = (ROOT / "port/scripts/caduceus_install.py").read_text()
    return re.search(r'^RELEASE_TAG = "([^"]+)"', text, re.M).group(1)


def builder_files() -> list[Path]:
    rel = ROOT / "port/releases" / release_tag()
    return ([ROOT / "port/scripts" / s for s in SCRIPTS]
            + sorted((ROOT / "port/config").glob("*.json"))
            + [rel / "edits.json", rel / "variants.json"])


def fetch_pyodide(cache: Path | None) -> bytes:
    if cache and cache.is_file():
        data = cache.read_bytes()
    else:
        with urllib.request.urlopen(PYODIDE_URL) as res:
            data = res.read()
    digest = base64.b64encode(hashlib.sha512(data).digest()).decode()
    if digest != PYODIDE_SHA512:
        raise SystemExit(f"Pyodide hash mismatch: {digest}")
    return data


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--pyodide-tgz", type=Path, help="use a local copy of the Pyodide package")
    args = ap.parse_args()
    out = args.out
    (out / "pyodide").mkdir(parents=True, exist_ok=True)
    for name in ("index.html", "app.js", "worker.js"):
        shutil.copyfile(WEB / name, out / name)
    commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True,
                            check=True).stdout.strip()
    with zipfile.ZipFile(out / "builder.zip", "w", zipfile.ZIP_DEFLATED) as z:
        z.write(WEB / "glue.py", "glue.py")
        z.writestr("site.json", json.dumps({"commit": commit}))
        for f in builder_files():
            z.write(f, f.relative_to(ROOT).as_posix())
    with tarfile.open(fileobj=io.BytesIO(fetch_pyodide(args.pyodide_tgz)), mode="r:gz") as tar:
        for name in PYODIDE_FILES:
            (out / "pyodide" / name).write_bytes(tar.extractfile(f"package/{name}").read())
    total = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    print(f"{out}: {release_tag()} at {commit[:7]}, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
