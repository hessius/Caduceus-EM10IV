"""Runs the double-click installer (port/scripts/caduceus_install.py) inside Pyodide.

The page builds nothing itself: this file only adapts the two places where the builder starts another
process (the look pack generator and `git rev-parse`), which a browser can't do.
"""
from __future__ import annotations

import contextlib
import hashlib
import io
import json
import os
import runpy
import subprocess
import sys
import types
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent
sys.path.insert(0, str(REPO / "port/scripts"))
import build_em10iv as b  # noqa: E402
import caduceus_install as inst  # noqa: E402

SITE = json.loads((REPO / "site.json").read_text())
OUT = REPO / "SD card files"


def _run(cmd, **_kw):
    cmd = [str(c) for c in cmd]
    if cmd[0] == "git":
        return subprocess.CompletedProcess(cmd, 0, SITE["commit"] + "\n", "")
    if len(cmd) > 1 and cmd[1].endswith(".py"):
        script, argv, path = cmd[1], sys.argv, list(sys.path)
        sys.argv = cmd[1:]
        sys.path.insert(0, str(Path(script).parent))
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                runpy.run_path(script, run_name="__main__")
        except SystemExit as exc:
            if exc.code not in (None, 0):
                raise RuntimeError(f"{Path(script).name} failed: {exc.code}")
        finally:
            sys.argv, sys.path[:] = argv, path
        return subprocess.CompletedProcess(cmd, 0, "", "")
    raise RuntimeError(f"this step needs the desktop installer: {cmd[0]}")


b.subprocess = types.SimpleNamespace(run=_run, CompletedProcess=subprocess.CompletedProcess)


def _release():
    rel = json.loads(inst.RECIPE.read_text())["release"]
    stored = json.loads((inst.RECIPE.parent / "variants.json").read_text())
    base = [f for f, m in b.RELEASE_FLAG_MODULES.items() if m in rel["modules"]]
    return rel, stored, base


_REL, _STORED, _BASE = _release()


def _defaults():
    d = {f: f in _BASE for f in b.OPTIONAL_RELEASE_FLAGS}
    d["color_creator"] = _REL.get("film_entry") == inst.CC_ENTRY
    return d


def options():
    """The installer's questions, with the release's choice as the default."""
    questions = list(inst.QUESTIONS)
    questions.append(("crash_log", "Crash logger: saves a small file on the card after a crash, to help find the cause"))
    d = _defaults()
    if "btn_fn" in _BASE:  # this build only adds a camera setting, off until switched on (feature_ir_swap)
        questions = [(k, "IR swap button action, for infrared-converted cameras (swaps red and blue only while "
                         "you switch it on in the camera)" if k == "ir_swap" else q) for k, q in questions]
    return json.dumps({"tag": _REL["tag"], "commit": SITE["commit"],
                       "options": [{"key": k, "label": q, "default": d[k]} for k, q in questions if k in d]})


def _blocked(choice):
    """True if the release has no build for this combination of options."""
    entry = _REL.get("film_entry") if choice["color_creator"] else inst.ART_ENTRY
    fixed = [f for f in _BASE if f not in b.OPTIONAL_RELEASE_FLAGS]
    flags = [f for f in b.RELEASE_FLAG_MODULES if f in fixed or choice.get(f)]
    key = b.variant_key(entry, flags)
    return key != b.variant_key(_REL.get("film_entry"), _BASE) and key not in _STORED["variants"]


def check(choice_json):
    """For each option, whether flipping it from the current choice still has a build."""
    choice = {**_defaults(), **json.loads(choice_json)}
    return json.dumps({"ok": not _blocked(choice),
                       "locked": [k for k in choice if _blocked({**choice, k: not choice[k]})]})


def _args(choice):
    args = []
    for key, default in _defaults().items():
        value = choice.get(key, default)
        if value == default:
            continue
        if key == "color_creator":
            args.append("--art-only")
        else:
            args.append(("--" if value else "--no-") + key.replace("_", "-"))
    return args


def _use_looks(path):
    """Replaces the built starter pack with the looks picked on the page, and updates the checksums."""
    looks, sums = OUT / "EM10MOD/LOOKS.BIN", OUT / "SHA256SUMS.txt"
    sha = lambda f: hashlib.sha256(f.read_bytes()).hexdigest()
    old = sha(looks)
    looks.write_bytes(Path(path).read_bytes())
    info = OUT / "BUILD_INFO.txt"
    if info.is_file():
        info.write_text(info.read_text().replace(old, sha(looks)))
    names = [line.split("  ", 1)[1] for line in sums.read_text().splitlines()]
    sums.write_text("".join(f"{sha(OUT / n)}  {n}\n" for n in names))


def _add_usb_charging():
    """The two empty files that switch charging while on (experimental) on."""
    sums = OUT / "SHA256SUMS.txt"
    with sums.open("a") as out:
        for name in ("EM10MOD/USBLIVE.ON", "EM10MOD/USBCHG.ON"):
            (OUT / name).write_bytes(b"")
            out.write(f"{hashlib.sha256(b'').hexdigest()}  {name}\n")


def _add_curves(path):
    data = Path(path).read_bytes()
    (OUT / "EM10MOD/CURVES.BIN").write_bytes(data)
    with (OUT / "SHA256SUMS.txt").open("a") as out:
        out.write(f"{hashlib.sha256(data).hexdigest()}  EM10MOD/CURVES.BIN\n")


def build(stock_path, choice_json, zip_path, looks_path="", usb_charging=False, curves_path=""):
    log = io.StringIO()
    argv = ["--yes", "--force", "--stock", stock_path, "--out", str(OUT), *_args(json.loads(choice_json))]
    try:
        with contextlib.redirect_stdout(log), contextlib.redirect_stderr(log):
            status = inst.main(argv)
    except SystemExit as exc:
        status = exc.code if isinstance(exc.code, int) else 1
        if not isinstance(exc.code, int):
            log.write(f"{exc.code}\n")
    # The installer's closing lines talk about a folder; the page gives its own steps.
    text = log.getvalue().split("\nNext (full steps", 1)[0]
    if status:
        return json.dumps({"status": status, "log": text})
    if looks_path:
        _use_looks(looks_path)
    if usb_charging:
        _add_usb_charging()
    if curves_path:
        _add_curves(curves_path)
    # Stored, not compressed: fast, and the archive never leaves this computer.
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_STORED) as z:
        for f in sorted(OUT.rglob("*")):
            if f.is_file():
                z.write(f, f"SD card files/{f.relative_to(OUT).as_posix()}")
    sums = (OUT / "SHA256SUMS.txt").read_text()
    for f in sorted(OUT.rglob("*"), reverse=True):
        os.rmdir(f) if f.is_dir() else os.remove(f)
    return json.dumps({"status": 0, "log": text, "sums": sums})
