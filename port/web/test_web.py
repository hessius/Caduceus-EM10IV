#!/usr/bin/env python3
"""Builds with the desktop installer and with the browser page, and compares the files byte for byte.

  python3 port/web/test_web.py                   # synthetic stock file (no firmware needed)
  python3 port/web/test_web.py --stock PATH      # your real E140 v1.1 file

Needs node with Playwright and its Chromium. The synthetic file holds only the bytes the recipe
expects to find, in an otherwise empty image; its size and hash replace the real ones in a
temporary copy of the repository.
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import http.server
import json
import shutil
import struct
import subprocess
import sys
import tempfile
import threading
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

DRIVER = r"""
const fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const [url, stock, zip, unchecked] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const outside = [];
  page.on('request', (r) => { if (!r.url().startsWith(url) && !r.url().startsWith('blob:')) outside.push(r.url()); });
  await page.goto(url);
  await page.locator('#build').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('Ready'), null, { timeout: 120000 });
  // The picker's default pack must be byte-identical to the release's starter pack.
  await page.waitForSelector('#looks-download[href]');
  const pick = async (path) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#looks-download')]);
    await dl.saveAs(path);
  };
  await pick(zip + '.looks-default');
  // Opening the downloaded file again must give the same pack back.
  await page.setInputFiles('#open-looks', zip + '.looks-default');
  await page.waitForFunction(() => document.getElementById('looks-note').textContent.startsWith('Opened 32'));
  await pick(zip + '.looks-reopened');
  if (!fs.readFileSync(zip + '.looks-default').equals(fs.readFileSync(zip + '.looks-reopened'))) throw new Error('reopened LOOKS.BIN differs');
  await page.click('#tab-all');
  if (unchecked) { // second case: also leave out one look
    await page.locator('#look-list input[value="Sepia"]').uncheck();
    await page.locator('#usb-charging').check();
    await pick(zip + '.looks-picked');
  }
  for (const key of unchecked ? unchecked.split(',') : []) await page.locator(`input[name=${key}]`).click();
  await page.setInputFiles('#stock', stock);
  const t = Date.now();
  await page.click('#build-btn');
  await page.waitForSelector('#result:not([hidden])', { timeout: 600000 });
  const ok = await page.isVisible('#ok');
  if (ok) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
    await dl.saveAs(zip);
  }
  const locked = await page.$$eval('#options input:disabled', (els) => els.map((e) => e.name));
  console.log(JSON.stringify({ ok, seconds: (Date.now() - t) / 1000, locked, outside, log: await page.textContent('#log') }));
  await browser.close();
})();
"""


def synthetic(repo: Path, work: Path) -> Path:
    sys.path.insert(0, str(repo / "port/scripts"))
    import build_em10iv as b
    cfg_path = repo / "port/config/e140.json"
    cfg = json.loads(cfg_path.read_text())
    base, size = int(cfg["stock"]["main_base"], 16), int(cfg["stock"]["main_size"])
    tag = next(line.split('"')[1] for line in (repo / "port/scripts/caduceus_install.py").read_text().splitlines()
               if line.startswith("RELEASE_TAG ="))
    rel = repo / "port/releases" / tag
    main = bytearray(size)
    pool = json.loads((rel / "variants.json").read_text())["pool"]
    for e in pool + json.loads((rel / "edits.json").read_text())["edits"]:
        if isinstance(e, dict) and "expect" in e:
            off = int(e["addr"], 16) - base
            main[off:off + len(e["expect"]) // 2] = bytes.fromhex(e["expect"])
    head = struct.pack("<2s6xIIH2xH", b"OE", base, size, 0, 0x100).ljust(32, b"\0")
    data = b.oe_build_component(head, bytes(main), head)
    cfg["stock"].update(size=len(data), sha256=hashlib.sha256(data).hexdigest(),
                        main_sha256=hashlib.sha256(main).hexdigest())
    cfg_path.write_text(json.dumps(cfg, indent=2))
    path = work / "synthetic.BIN"
    path.write_bytes(data)
    return path


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--stock", type=Path)
    ap.add_argument("--pyodide-tgz", type=Path)
    args = ap.parse_args()
    failures = 0
    with tempfile.TemporaryDirectory() as td:
        work = Path(td)
        repo = work / "repo"
        subprocess.run(["git", "clone", "-q", "--no-hardlinks", str(ROOT), str(repo)], check=True)
        for d in ("port/web", "port/scripts", "port/config"):  # test uncommitted changes too
            shutil.copytree(ROOT / d, repo / d, dirs_exist_ok=True)
        stock = args.stock.resolve() if args.stock else synthetic(repo, work)
        site = work / "site"
        extra = ["--pyodide-tgz", str(args.pyodide_tgz)] if args.pyodide_tgz else []
        subprocess.run([sys.executable, str(repo / "port/web/build_site.py"), "--out", str(site), *extra], check=True)
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a):
                pass

        handler = functools.partial(Quiet, directory=str(site))
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        driver = work / "driver.js"
        driver.write_text(DRIVER)
        cases = [("defaults", "", []),
                 ("options", "color_creator,xpan,movie_4k_150", ["--art-only", "--no-xpan", "--movie-4k-150"])]
        for name, clicks, flags in cases:
            native, zpath = work / f"native-{name}", work / f"{name}.zip"
            subprocess.run([sys.executable, str(repo / "port/scripts/caduceus_install.py"), "--yes",
                            "--stock", str(stock), "--out", str(native), *flags], check=True, capture_output=True)
            res = subprocess.run(["node", str(driver), url, str(stock), str(zpath), clicks],
                                 capture_output=True, text=True)
            if res.returncode:
                print(res.stderr)
                return 1
            info = json.loads(res.stdout)
            if not info["ok"]:
                print(info["log"])
                return 1
            with zipfile.ZipFile(zpath) as z:
                web = {n.removeprefix("SD card files/"): z.read(n) for n in z.namelist()}
            desk = {f.relative_to(native).as_posix(): f.read_bytes() for f in native.rglob("*") if f.is_file()}
            differs = sorted(n for n in web.keys() | desk.keys() if web.get(n) != desk.get(n))
            default = Path(f"{zpath}.looks-default").read_bytes()
            if default != desk["EM10MOD/LOOKS.BIN"]:
                print(f"{name}: the picker's default LOOKS.BIN differs from the installer's")
                failures += 1
            if clicks:  # the picked looks replace the pack, and every checksum still matches
                picked = Path(f"{zpath}.looks-picked").read_bytes()
                sums = dict(line.split("  ", 1)[::-1] for line in web["SHA256SUMS.txt"].decode().splitlines())
                bad = [n for n, h in sums.items() if hashlib.sha256(web[n]).hexdigest() != h]
                if web["EM10MOD/LOOKS.BIN"] != picked or picked == default or bad:
                    print(f"{name}: picked looks are not in the zip, or bad checksums: {bad}")
                    failures += 1
                usb = {"EM10MOD/USBLIVE.ON", "EM10MOD/USBCHG.ON"}
                if not usb <= web.keys() or any(web[n] for n in usb):
                    print(f"{name}: the charging files are missing or not empty")
                    failures += 1
                differs = [n for n in differs if n not in ("EM10MOD/LOOKS.BIN", *usb, "BUILD_INFO.txt", "SHA256SUMS.txt")]
            failures += bool(differs) or bool(info["outside"])
            print(f"{name}: {len(desk)} files, differ: {differs or 'none'}, build {info['seconds']:.0f} s, "
                  f"outside requests: {info['outside'] or 'none'}, locked: {info['locked']}")
            print("  " + desk["SHA256SUMS.txt"].decode().replace("\n", "\n  ").rstrip())
        server.shutdown()
    print("FAIL" if failures else "PASS")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
