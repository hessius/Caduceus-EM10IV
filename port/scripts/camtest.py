#!/usr/bin/env python3
"""Mac side of the card-scripted camera test (issue 199, port/docs/v0.5.4_key_press.md section 8).

  camtest.py compile SCRIPT                 show the PLAY.TXT a script becomes
  camtest.py put SCRIPT CARD                write it to CARD/EM10MOD/PLAY.TXT (and remove an old RESULT.TXT)
  camtest.py report SCRIPT CARD             read the result back; exit 0 pass, 1 fail, 2 did not run
  camtest.py emu SCRIPT EDITS.json          the same three steps in om-emu (emulator-only)

The camera needs a build with --play. Nothing outside CARD/EM10MOD/ is ever written.
"""
from __future__ import annotations

import argparse
import datetime
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HEAD = "CADUCEUS PLAY 1"
MAX_STEPS, MAX_BYTES, HOLD_MIN, GAP_MIN = 48, 1024, 100, 200
KEYS = {"info": 0x1205, "menu": 0x89, "up": 0x05, "down": 0x06, "left": 0x07, "right": 0x08, "ok": 0x04, "play": 0x87,
        "0x1208": 0x1208, "0x1209": 0x1209, "0x1224": 0x1224, "0x2302": 0x2302}
DIALS = {"main": 0x1902, "sub": 0x1903}
SHUTTER = {"half": 0x100, "full": 0x101}
RESULTS = {1: "done", 2: "interrupted by a real key", 3: "screen not allowed for a press", 4: "no timer",
           5: "key call refused", 6: "waited too long for a screen", 7: "screen was not the expected one"}


class ScriptError(Exception):
    pass


def compile_script(text: str) -> tuple[str, list[dict]]:
    """Readable script -> (PLAY.TXT, one entry per camera step: {line, src, note, state})."""
    steps: list[tuple[str, dict]] = []
    held = 0                                    # 1 half, 2 full

    def num(word: str, lo: int, hi: int = 0xFFFF, base: int = 10) -> int:
        try:
            v = int(word, base)
        except ValueError:
            raise ScriptError(f"not a number: {word}") from None
        if not lo <= v <= hi:
            raise ScriptError(f"{word} is outside {lo}..{hi}")
        return v

    def add(code: str, **extra) -> None:
        steps.append((code, {"line": n, "src": line, **extra}))

    def shutter(op: str, which: str) -> None:
        nonlocal held
        bit = 1 if which == "half" else 2
        ok = {("S", 1): held == 0, ("S", 2): held == 1, ("U", 2): held == 3, ("U", 1): held == 1}[(op, bit)]
        if not ok:
            raise ScriptError(f"{'press' if op == 'S' else 'release'} {which} is out of order")
        held ^= bit
        add(f"{op} {SHUTTER[which]:04x}")

    for n, raw in enumerate(text.splitlines(), 1):
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        w = line.split()
        cmd, args = w[0].lower(), w[1:]
        try:
            if cmd == "key" and 1 <= len(args) <= 3:
                if args[0].lower() not in KEYS:
                    raise ScriptError(f"key {args[0]} is not allowed")
                hold = num(args[1], HOLD_MIN) if len(args) > 1 else 150
                gap = num(args[2], GAP_MIN) if len(args) > 2 else 800
                if args[0].lower() == "ok" and held:
                    raise ScriptError("OK while the shutter is held")
                add(f"K {KEYS[args[0].lower()]:04x} {hold:04x} {gap:04x}")
            elif cmd == "dial" and len(args) == 2 and args[0] in DIALS:
                turns = num(args[1], -20, 20)
                for _ in range(abs(turns)):
                    add(f"D {DIALS[args[0]]:04x} {'+' if turns > 0 else '-'}")
            elif cmd == "wait" and len(args) == 1:
                add(f"W {num(args[0], 0):04x}")
            elif cmd == "await" and len(args) == 3 and args[0] == "state":
                state = num(args[1], 1, 0xFFFE, 16)
                add(f"A {state:04x} {num(args[2], 0):04x}", state=state)
            elif cmd == "expect" and len(args) == 2 and args[0] == "state":
                state = num(args[1], 1, 0xFFFE, 16)
                add(f"X {state:04x}", state=state)
            elif cmd == "log" and args:
                add(f"L {len(steps):04x}", note=line[3:].strip())
            elif cmd in ("press", "release") and len(args) == 1 and args[0] in SHUTTER:
                shutter("S" if cmd == "press" else "U", args[0])
            elif cmd == "shot" and not args:
                if held:
                    raise ScriptError("shot while the shutter is held")
                shutter("S", "half")
                add("W 0190")
                shutter("S", "full")
                add("W 0064")
                shutter("U", "full")
                shutter("U", "half")
            else:
                raise ScriptError("unknown command or wrong number of words")
        except ScriptError as err:
            raise ScriptError(f"line {n}: {line}: {err}") from None
    if not steps:
        raise ScriptError("the script has no steps")
    if len(steps) > MAX_STEPS:
        raise ScriptError(f"{len(steps)} camera steps; the camera takes at most {MAX_STEPS}")
    out = "\r\n".join([HEAD, *[c for c, _ in steps], "END", ""])
    if len(out) > MAX_BYTES:
        raise ScriptError(f"{len(out)} bytes; the camera reads at most {MAX_BYTES}")
    return out, [info for _, info in steps]


def load(path: str) -> tuple[str, list[dict]]:
    try:
        return compile_script(Path(path).read_text(encoding="utf-8"))
    except (OSError, ScriptError) as err:
        sys.exit(f"{path}: {err}")


def check(play: str, steps: list[dict], on_card: str | None, result: str | None) -> tuple[int, list[str]]:
    """What the two files on the card say -> (exit code, report lines)."""
    if on_card is None:
        return 2, ["DID NOT RUN: there is no PLAY.TXT on the card"]
    if on_card[1:] != play[1:]:
        return 2, ["DID NOT RUN: PLAY.TXT on the card is from another script"]
    if on_card == play:
        return 2, ["DID NOT RUN: the camera has not taken the script (no --play build, or it refused the file)"]
    if result is None:
        return 1, ["FAIL: the camera started the script and wrote no RESULT.TXT (crash, power off, or no key "
                   "press after the script ended)"]
    lines = result.splitlines()
    try:
        head = lines[0].split()
        assert head[:3] == ["CADUCEUS", "PLAY", "RESULT"] and head[4] == "STEP" and lines[-1] == "END"
        code, at = int(head[3], 16), int(head[5], 16)
        seen = {int(a, 16): int(b, 16) for a, b in (x.split() for x in lines[1:-1])}
    except (AssertionError, IndexError, ValueError):
        return 1, ["FAIL: RESULT.TXT is incomplete or damaged"]
    out = []
    for i, s in enumerate(steps):
        state = f"screen {seen[i]:04x}" if i in seen else "not run"
        bad = code != 1 and i == at
        out.append(f"{'FAIL' if bad else 'ok  ' if i in seen else '-   '} line {s['line']:3} {s['src']:<28} {state}")
    ok = code == 1 and at == len(steps) and len(seen) == len(steps)
    out.append(f"{'PASS' if ok else 'FAIL'}: {RESULTS.get(code, f'result {code}')}, {len(seen)} of {len(steps)} steps ran")
    return 0 if ok else 1, out


def mod_dir(card: str) -> Path:
    root = Path(card)
    if not root.is_dir():
        sys.exit(f"{card}: not a folder (give the card's volume, for example /Volumes/NO NAME)")
    d = root / "EM10MOD"
    if d.is_symlink():
        sys.exit(f"{d} is a link; not writing")
    d.mkdir(exist_ok=True)
    return d


def read(path: Path) -> str | None:
    return path.read_bytes().decode("latin-1") if path.is_file() else None


def put(play: str, card: str) -> None:
    d = mod_dir(card)
    (d / "RESULT.TXT").unlink(missing_ok=True)
    (d / "PLAY.TXT").write_bytes(play.encode("ascii"))


def report(name: str, play: str, steps: list[dict], card: str) -> int:
    d = Path(card) / "EM10MOD"
    code, lines = check(play, steps, read(d / "PLAY.TXT"), read(d / "RESULT.TXT"))
    notes = [f"     line {s['line']:3} note: {s['note']}" for s in steps if "note" in s]
    print("\n".join([f"camtest {name} {datetime.datetime.now():%Y-%m-%d %H:%M}", *lines, *notes]))
    return code


def emu(name: str, play: str, steps: list[dict], edits: str) -> int:
    with tempfile.TemporaryDirectory(prefix="camtest-") as tmp:
        card = Path(tmp)
        put(play, tmp)
        r = subprocess.run(["node", str(ROOT / "port/scripts/camtest_emu.mjs"), str(Path(edits).resolve()), str(card)],
                           cwd=ROOT)
        if r.returncode:
            sys.exit("om-emu run failed")
        print("(om-emu run: emulator-only)")
        return report(name, play, steps, str(card))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["compile", "put", "report", "emu"])
    ap.add_argument("script")
    ap.add_argument("target", nargs="?", help="card folder, or edits.json for emu")
    a = ap.parse_args(argv)
    if a.cmd != "compile" and not a.target:
        ap.error(f"{a.cmd} needs a card folder or edits.json")
    play, steps = load(a.script)
    if a.cmd == "compile":
        sys.stdout.write(play)
        print(f"# {len(steps)} of {MAX_STEPS} steps, {len(play)} of {MAX_BYTES} bytes", file=sys.stderr)
    elif a.cmd == "put":
        put(play, a.target)
        print(f"written: {a.target}/EM10MOD/PLAY.TXT ({len(steps)} steps). Eject the card before removing it.")
    elif a.cmd == "report":
        return report(Path(a.script).stem, play, steps, a.target)
    else:
        return emu(Path(a.script).stem, play, steps, a.target)
    return 0


if __name__ == "__main__":
    sys.exit(main())
