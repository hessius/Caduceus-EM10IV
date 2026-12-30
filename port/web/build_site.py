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
import html
import io
import json
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "port/web"
REPO_URL = "https://github.com/hessius/Caduceus-EM10IV"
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


def curve_record(spec: dict) -> str:
    """A look's 8 bytes of EM10MOD/CURVES.BIN (v0.5.4): 15 signed nibbles, r, g and b at five points."""
    rgb = spec.get("rgb") or {}
    vals = [v for ch in "rgb" for v in rgb.get(ch) or [0] * 5]
    if len(vals) != 15 or not all(-7 <= v <= 7 for v in vals):
        raise SystemExit(f"bad rgb curves in {spec['name']}")
    return sum((v & 15) << 4 * i for i, v in enumerate(vals)).to_bytes(8, "little").hex()


def looks_data() -> dict:
    """The starter pack and port/looks/packs/*.json, each look packed ready for looks.js."""
    sys.path[:0] = [str(ROOT / "port/scripts"), str(ROOT / "port/scripts/emu_harness")]
    import make_looks_bin as mk
    import make_starter_looks as starter
    with tempfile.TemporaryDirectory() as td:
        blob = starter.build(Path(td) / "LOOKS.BIN")  # also clamps STARTER_LOOKS as shipped
    notes = json.loads((WEB / "look_notes.json").read_text())
    n = len(starter.STARTER_LOOKS)
    looks = [{"name": s["name"], "group": notes[s["name"]][0], "text": notes[s["name"]][1], "default": True,
              "record": blob[64 + 64 * i:128 + 64 * i].hex(),
              "ext": blob[64 + 64 * n + 16 * i:80 + 64 * n + 16 * i].hex()}
             for i, s in enumerate(starter.STARTER_LOOKS)]
    # Packs give hues the way the Control Panel means them. Firmware before v0.5.4 turns them the other way.
    reversed_hue = tuple(int(x) for x in re.findall(r"\d+", release_tag())[:3]) < (0, 5, 4)
    for path in sorted((ROOT / "port/looks/packs").glob("*.json")):
        pack = json.loads(path.read_text())
        for s in pack["looks"]:
            spec = {"class": 0, "slot_mask": 3, "flags": 3, **s}
            if reversed_hue:
                spec["hue"] = [-v for v in spec.get("hue", [0] * 12)]
            looks.append({"name": s["name"], "group": pack["group"], "text": s["text"], "default": False,
                          "record": mk.pack_look_record(spec).hex(), "ext": mk.pack_ext_record(spec).hex(), "curves": curve_record(spec)})
    names = [l["name"] for l in looks]
    if len(set(names)) != len(names):
        raise SystemExit("duplicate look names")
    # What a stored hue value does on this firmware, for the example pictures: before v0.5.4 it turns the other way.
    return {"max": 32, "hueSign": -1 if reversed_hue else 1, "looks": looks}


def _inline(text: str) -> str:
    """Inline Markdown of the release notes: code, bold, links and issue numbers."""
    codes: list[str] = []

    def keep(m):
        codes.append(f"<code>{html.escape(m[1])}</code>")
        return f"\0{len(codes) - 1}\0"
    text = re.sub(r"`([^`]*)`", keep, text)
    text = html.escape(text, quote=False)

    def link(m):
        url = m[2] if m[2].startswith("https://") else f"{REPO_URL}/blob/main/docs/{m[2]}"
        return f'<a href="{url.replace(chr(34), "%22")}">{m[1]}</a>'
    text = re.sub(r"\[([^\]]*)\]\(([^)\s]+)\)", link, text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<![\w/&])#(\d+)", rf'<a href="{REPO_URL}/issues/\1">#\1</a>', text)
    return re.sub("\0(\\d+)\0", lambda m: codes[int(m[1])], text)


def _blocks(lines: list[str]) -> str:
    out: list[str] = []
    kind, buf = "", []

    def flush():
        nonlocal kind, buf
        if kind == "ul":
            out.append("<ul>" + "".join(f"<li>{_inline(x)}</li>" for x in buf) + "</ul>")
        elif kind == "quote":
            out.append(f"<blockquote>{_inline(' '.join(buf))}</blockquote>")
        elif kind == "p":
            out.append(f"<p>{_inline(' '.join(buf))}</p>")
        elif kind == "table":
            rows = [[c.strip() for c in r.strip("|").split("|")] for r in buf if not re.fullmatch(r"[|:\- ]+", r)]
            out.append("<table>" + "".join("<tr>" + "".join(f"<td>{_inline(c)}</td>" for c in r) + "</tr>"
                                           for r in rows) + "</table>")
        elif kind == "pre":
            out.append(f"<pre>{html.escape(chr(10).join(buf))}</pre>")
        kind, buf = "", []

    for line in lines:
        s = line.strip()
        if kind == "pre":
            if s.startswith("```"):
                flush()
            else:
                buf.append(line)
            continue
        item = re.match(r"(?:[-*]|\d+\.) +(.*)", s)
        new, text = (("pre", None) if s.startswith("```") else ("h", s.lstrip("# ")) if s.startswith("#")
                     else ("ul", item[1]) if item else ("quote", s[1:].strip()) if s.startswith(">")
                     else ("table", s) if s.startswith("|") else ("p", s) if s else ("", None))
        if kind == "ul" and new == "p" and line.startswith(" "):
            buf[-1] += " " + s  # a wrapped list item
            continue
        if new != kind:
            flush()
            kind = new
        if new == "h":
            out.append(f"<h4>{_inline(text)}</h4>")
            kind = ""
        elif text is not None:
            buf.append(text)
    flush()
    return "".join(out)


def changelog(current: str) -> str:
    """docs/RELEASE_NOTES.md as one fold per version, the current release open."""
    text = (ROOT / "docs/RELEASE_NOTES.md").read_text()
    out = []
    for section in re.split(r"^## ", text, flags=re.M)[1:]:
        title, _, body = section.partition("\n")
        is_open = " open" if title.split()[0] == current else ""
        out.append(f'<details class="log"{is_open}><summary>{_inline(title)}</summary>{_blocks(body.splitlines())}</details>')
    return "".join(out)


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
    for name in ("style.css", "app.js", "looks.js", "thumbs.js", "worker.js"):
        shutil.copyfile(WEB / name, out / name)
    shutil.copytree(WEB / "img", out / "img", dirs_exist_ok=True)
    tag = release_tag()
    page = (WEB / "index.html").read_text().replace("{{tag}}", tag).replace("{{changelog}}", changelog(tag))
    (out / "index.html").write_text(page)
    (out / "looks.json").write_text(json.dumps(looks_data()))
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
