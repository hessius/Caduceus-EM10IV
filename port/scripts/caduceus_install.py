#!/usr/bin/env python3
"""Caduceus installer for the OM-D E-M10 Mark IV (E140, firmware v1.1).

Builds a ready-to-copy SD card folder from your own official E140 v1.1 firmware:
  DCOLYMP/E1409999.BIN   patched update -> SD card
  restore/E1409999.BIN   stock 1.1 main -> keep on the computer
  EM10MOD/LOOKS.BIN      starter looks  -> SD card
  BUILD_INFO.txt, SHA256SUMS.txt, README.txt

By default it applies the committed release recipe (port/releases/<RELEASE_TAG>/edits.json),
exactly like `build_em10iv.py --from-edits`: no MN10300 toolchain needed, and the output is
byte-identical to the published release. That release includes vertical-video rotation (#125).

Optional extras change the build, so they are assembled from the patch sources with the same
module list as `build_em10iv.py --release` and need the MN10300 toolchain
(`bash port/scripts/setup_toolchain.sh`):
  --ir-swap        swap red and blue for IR-converted bodies only (#39)
  --movie-4k-150   record 4K at 150 Mbit/s instead of 100 (needs a V30 card) (#39)
  --no-video-rot   leave out vertical-video rotation (#125)

It never flashes, downloads or redistributes firmware. The stock file is verified (size and
SHA-256) before anything is built.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "port/scripts"))
import build_em10iv as b  # noqa: E402

RELEASE_TAG = "v0.4.1"
RECIPE = ROOT / "port/releases" / RELEASE_TAG / "edits.json"
STOCK_NAME = "OLY_E_140_1100_0000_0000.BIN"
# installer option -> build_em10iv RELEASE_FLAG_MODULES key
OPT_IN = {"ir-swap": "ir_swap", "movie-4k-150": "movie_4k_150"}
# --features names from older installer versions that are now part of every build
ALWAYS_ON = {"video-rot", "base-curve", "lcd-tint", "grain", "halation", "halation-cpu",
             "sec6-ext", "art-atlas", "art-ux"}


def find_stock(explicit: str | None) -> Path | None:
    candidates = []
    if explicit:
        candidates.append(Path(explicit).expanduser())
    candidates += [
        ROOT / "firmware/stock" / STOCK_NAME,
        Path.home() / "Downloads" / STOCK_NAME,
        Path.cwd() / STOCK_NAME,
    ]
    for p in candidates:
        if p.is_file():
            return p
    return None


def load_stock(path: Path, cfg: dict):
    data = path.read_bytes()
    if len(data) != int(cfg["stock"]["size"]):
        raise SystemExit(f"stock size mismatch: {len(data):,} != {cfg['stock']['size']:,}")
    sha = hashlib.sha256(data).hexdigest()
    if sha != cfg["stock"]["sha256"]:
        raise SystemExit(f"stock SHA-256 mismatch: {sha} != {cfg['stock']['sha256']}")
    comps = b.oe_parse(data)
    by_kind = {c["kind"]: c for c in comps}
    main = by_kind.get(0x100)
    if main is None or len(main["dec"]) != int(cfg["stock"]["main_size"]):
        raise SystemExit("stock 0x100 component missing or wrong size")
    msha = hashlib.sha256(main["dec"]).hexdigest()
    if msha != cfg["stock"]["main_sha256"]:
        raise SystemExit(f"decoded 0x100 SHA-256 mismatch: {msha}")
    return by_kind


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--stock", help=f"path to the official {STOCK_NAME} (default: firmware/stock/, ~/Downloads, .)")
    ap.add_argument("--ir-swap", action="store_true", help="IR-converted bodies only: swap red and blue")
    ap.add_argument("--movie-4k-150", action="store_true", help="4K at 150 Mbit/s (needs a V30 card)")
    ap.add_argument("--no-video-rot", action="store_true", help="leave out vertical-video rotation")
    ap.add_argument("--features", help=argparse.SUPPRESS)  # older comma-separated form: ir-swap,movie-4k-150
    ap.add_argument("--film-entry", help=argparse.SUPPRESS)  # older installers; only the release's entry is built
    ap.add_argument("--out", type=Path, default=ROOT / "SD card files",
                    help="output folder (default: 'SD card files')")
    ap.add_argument("--force", action="store_true", help="replace an existing output folder")
    ap.add_argument("--yes", action="store_true", help="don't ask for confirmation")
    args = ap.parse_args(argv)
    for name in (x.strip() for x in (args.features or "").split(",") if x.strip()):
        if name in OPT_IN:
            setattr(args, OPT_IN[name], True)
        elif name not in ALWAYS_ON:
            ap.error(f"unknown feature {name!r}; options are --ir-swap, --movie-4k-150, --no-video-rot")
    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    cfg = b.load_cfg()
    recipe = json.loads(RECIPE.read_text())
    rel = recipe["release"]
    film_entry = rel.get("film_entry")
    if args.film_entry and args.film_entry != film_entry:
        print(f"--film-entry is no longer an option: {RELEASE_TAG} is built with {film_entry}.", file=sys.stderr)
        return 2

    # The release's own flags (e.g. sharp_off, video_rot), then the user's changes.
    flags = [f for f, m in b.RELEASE_FLAG_MODULES.items() if m in rel["modules"]]
    if b.release_modules(rel["ux"], film_entry, [b.RELEASE_FLAG_MODULES[f] for f in flags])[0] != rel["modules"]:
        raise SystemExit(f"internal error: {RECIPE} does not match the builder's {film_entry} module list")
    extras = [o for o, f in OPT_IN.items() if getattr(args, f)]
    if args.no_video_rot:
        extras.append("no-video-rot")
    flags = [f for f in b.RELEASE_FLAG_MODULES
             if (f in flags or getattr(args, f, False)) and not (f == "video_rot" and args.no_video_rot)]
    custom = bool(extras)

    print(f"Caduceus {RELEASE_TAG} for the Olympus OM-D E-M10 Mark IV (E140, firmware 1.1)")
    print("This builds a firmware update on your computer. It does NOT flash the camera.")
    print("Unofficial and experimental: flashing can brick the camera or lose data.\n")

    stock_path = find_stock(args.stock)
    if stock_path is None:
        print(f"Could not find {STOCK_NAME}.", file=sys.stderr)
        print("Put the official E-M10 IV v1.1 firmware in your Downloads folder, or pass --stock PATH.", file=sys.stderr)
        return 2
    if custom and not b.AS.exists():
        print(f"Options ({', '.join('--' + e for e in extras)}) change the firmware, so they are built from the patch",
              file=sys.stderr)
        print("sources. That needs the MN10300 toolchain.", file=sys.stderr)
        print("Run `bash port/scripts/setup_toolchain.sh` (macOS/Linux), then try again.",
              file=sys.stderr)
        print(f"Without options, the installer builds the published {RELEASE_TAG} and needs nothing extra.", file=sys.stderr)
        return 2

    print(f"Stock firmware: {stock_path}")
    if custom:
        print(f"Build: {RELEASE_TAG} with {', '.join('--' + e for e in extras)} (not the published release; built from source)")
        if args.ir_swap:
            print("WARNING: --ir-swap is for infrared-converted cameras only. On a normal camera, red and blue swap.")
    else:
        print(f"Build: {RELEASE_TAG}, the published release (includes vertical-video rotation)")
    print(f"Output: {args.out}")

    if args.out.exists() and not args.force:
        print(f"Output exists: {args.out} (use --force to replace)", file=sys.stderr)
        return 2
    if not args.yes:
        if input("\nBuild now? [Y/n] ").strip().lower() not in ("", "y", "yes"):
            print("Nothing built.")
            return 1
    by_kind = load_stock(stock_path, cfg)
    if args.out.exists():
        shutil.rmtree(args.out)

    if custom:
        tag = f"{RELEASE_TAG}-custom"
        spec, _rows, ux = b.build_release_spec(
            cfg, by_kind, tag, rel["ux"], rel["fw_version"], film_entry,
            [b.RELEASE_FLAG_MODULES[f] for f in flags])
        spec["release"]["installer_options"] = extras
        out = b._write_release_tree(cfg, by_kind, spec, args.out, tag=tag, fw_version=rel["fw_version"], ux=ux)
    else:
        out = b.apply_release(cfg, by_kind, RECIPE, args.out)

    print(f"\nBuilt: {args.out}")
    print(f"  DCOLYMP/E1409999.BIN  {out['patch_len']:,} B  {out['patch_sha']}")
    print(f"  restore/E1409999.BIN  {out['restore_len']:,} B  {out['restore_sha']}")
    print(f"  EM10MOD/LOOKS.BIN     {out['looks_sha']}")
    print("\nNext (full steps in docs/INSTALL.md):")
    print("  1. Copy DCOLYMP/ and EM10MOD/ to the root of a camera-formatted card.")
    print("  2. Keep restore/E1409999.BIN on the computer, and put a copy on a separate, labelled restore card.")
    print("  3. Battery 100%, camera off: hold OK + Power until the LED is solid.")
    print("  4. Never power off or open the battery door while the LED is solid; wait for steady blinking.")
    print("  5. Afterwards, delete DCOLYMP/E1409999.BIN from the shooting card.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
