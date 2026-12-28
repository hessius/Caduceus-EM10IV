#!/usr/bin/env python3
"""Caduceus installer for the OM-D E-M10 Mark IV (E140, firmware v1.1).

Builds a ready-to-copy SD card folder from your own official E140 v1.1 firmware:
  DCOLYMP/E1409999.BIN   patched update -> SD card
  restore/E1409999.BIN   stock 1.1 main -> keep on the computer
  EM10MOD/LOOKS.BIN      starter looks  -> SD card
  BUILD_INFO.txt, SHA256SUMS.txt, README.txt

It applies the committed release recipe (port/releases/<RELEASE_TAG>/edits.json), exactly like
`build_em10iv.py --from-edits`: no MN10300 toolchain needed. With no options the output is
byte-identical to the published release.

Options (the feature table in docs/INSTALL.md lists every feature):
  --art-only       leave Color Creator stock; looks only in the Art menu
  --no-video-rot   leave out vertical-video rotation
  --movie-4k-150   record 4K at 150 Mbit/s instead of 100 (needs a V30 card)
  --no-xpan        leave out XPan (65:24) and 21:9 photo formats
  --no-movie-log   leave out Log video (movie mode + Picture Mode Muted)
  --no-border      leave out photo borders (not possible from v0.6.0 on: Lens Corr. draws its sign with them)
  --no-crash-log   leave out the crash logger
  --ir-swap        swap red and blue, for infrared-converted cameras only (from v0.6.0 on it is a button action that starts off)
  --panapring      Panasonic/Leica lens aperture ring in A and M (on in v0.5.2 and later; v0.5.0/v0.5.1 recipes: off)
  --no-panapring   leave out the aperture ring support
  --lv-bloom       show a look's Bloom in the photo live view (releases after v0.5.2-rc1)
  --no-lv-bloom    no Bloom in live view; photos keep it (releases after v0.5.2-rc1)

Every combination is stored next to the recipe (variants.json), so options need no toolchain
either. When run in a terminal without options or --yes, the installer asks about each option,
with the release's choice as the default.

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

RELEASE_TAG = "v0.9.0"
RECIPE = ROOT / "port/releases" / RELEASE_TAG / "edits.json"
STOCK_NAME = "OLY_E_140_1100_0000_0000.BIN"
CC_ENTRY, ART_ENTRY = "full-ux", "full-art"
# --features names from older installer versions: opt-ins, and names that are now always built in
FEATURE_ALIASES = {"ir-swap": "ir_swap", "movie-4k-150": "movie_4k_150"}
ALWAYS_ON = {"video-rot", "base-curve", "lcd-tint", "grain", "halation", "halation-cpu",
             "sec6-ext", "art-atlas", "art-ux", "exif-name"}
# (flag or entry, question, release default comes from the recipe)
QUESTIONS = [
    ("color_creator", "Color Creator looks: the colour-only way to use each look (n = Art menu only)"),
    ("video_rot", "Upright vertical videos: clips filmed with the camera on its side play the right way up"),
    ("movie_4k_150", "4K movies at 150 Mbit/s instead of 100 (needs a V30 card)"),
    ("border", "Photo borders: white or black frames, off until you pick one in the camera's Art menu"),
    ("xpan", "XPan (65:24) and 21:9 photo formats"),
    ("movie_log", "Log video: in movie mode, Picture Mode 'Muted' records a flat picture for colour grading"),
    ("ir_swap", "IR swap: swaps red and blue. ONLY for infrared-converted cameras"),
    ("panapring", "Panasonic/Leica lens aperture ring in A and M modes (camera-tested only with the DJI 15 mm)"),
    ("lv_bloom", "Bloom preview: show a look's Bloom glow in live view too (photos get it either way)"),
]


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
    ap.add_argument("--art-only", action="store_true", help="leave Color Creator stock (looks in the Art menu only)")
    ap.add_argument("--no-video-rot", action="store_true", help="leave out vertical-video rotation")
    ap.add_argument("--movie-4k-150", action="store_true", help="4K at 150 Mbit/s (needs a V30 card)")
    ap.add_argument("--xpan", action="store_true", help="include XPan (65:24) and 21:9 photo formats (default on)")
    ap.add_argument("--no-xpan", action="store_true", help="leave out XPan (65:24) and 21:9 photo formats")
    ap.add_argument("--movie-log", action="store_true", help="include Log video in Picture Mode Muted (default on)")
    ap.add_argument("--no-movie-log", action="store_true", help="leave out Log video (movie mode + Picture Mode Muted)")
    ap.add_argument("--no-border", action="store_true", help="leave out photo borders")
    ap.add_argument("--no-crash-log", action="store_true", help="leave out the crash logger (EM10MOD/CRASH.BIN)")
    ap.add_argument("--ir-swap", action="store_true", help="infrared-converted cameras only: swap red and blue")
    ap.add_argument("--panapring", action="store_true",
                    help="Panasonic/Leica lens aperture ring sets the aperture in A and M modes (default on from v0.5.2)")
    ap.add_argument("--no-panapring", action="store_true", help="leave out the aperture ring support")
    ap.add_argument("--lv-bloom", action="store_true", help="show a look's Bloom in the photo live view")
    ap.add_argument("--no-lv-bloom", action="store_true", help="no Bloom in live view (photos keep it)")
    ap.add_argument("--recipe", type=Path, default=RECIPE, help=argparse.SUPPRESS)  # tests: another committed recipe
    ap.add_argument("--features", help=argparse.SUPPRESS)  # older comma-separated form: ir-swap,movie-4k-150
    ap.add_argument("--film-entry", help=argparse.SUPPRESS)  # older installers: art-mode/full-art = --art-only
    ap.add_argument("--out", type=Path, default=ROOT / "SD card files",
                    help="output folder (default: 'SD card files')")
    ap.add_argument("--force", action="store_true", help="replace an existing output folder")
    ap.add_argument("--yes", action="store_true", help="don't ask anything; use the options given")
    args = ap.parse_args(argv)
    for name in (x.strip() for x in (args.features or "").split(",") if x.strip()):
        if name in FEATURE_ALIASES:
            setattr(args, FEATURE_ALIASES[name], True)
        elif name not in ALWAYS_ON:
            ap.error(f"unknown feature {name!r}; options are --art-only, --no-video-rot, "
                     "--movie-4k-150, --no-xpan, --no-movie-log, --no-border, --no-crash-log, --ir-swap")
    if args.xpan and args.no_xpan:
        ap.error("--xpan and --no-xpan are mutually exclusive")
    if args.movie_log and args.no_movie_log:
        ap.error("--movie-log and --no-movie-log are mutually exclusive")
    if args.panapring and args.no_panapring:
        ap.error("--panapring and --no-panapring are mutually exclusive")
    if args.lv_bloom and args.no_lv_bloom:
        ap.error("--lv-bloom and --no-lv-bloom are mutually exclusive")
    if args.film_entry in ("art-mode", ART_ENTRY):
        args.art_only = True
    elif args.film_entry not in (None, CC_ENTRY, "both", "full-ux"):
        ap.error(f"--film-entry {args.film_entry} is no longer an option; use --art-only to leave Color Creator stock")
    return args


def ask(question: str, default: bool) -> bool:
    hint = "[Y/n]" if default else "[y/N]"
    while True:
        try:
            ans = input(f"  {question}? {hint} ").strip().lower()
        except EOFError:
            raise SystemExit("\nNo answer; nothing built.")
        if not ans:
            return default
        if ans in ("y", "yes", "n", "no"):
            return ans.startswith("y")
        print("  Please answer y or n.")


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    cfg = b.load_cfg()
    print(f"Caduceus {args.recipe.parent.name} for the Olympus OM-D E-M10 Mark IV (E140, firmware 1.1)")
    print("This builds a firmware update on your computer. It does NOT flash the camera.")
    print("Unofficial and experimental: flashing can brick the camera or lose data.\n")

    if not args.recipe.is_file():
        print(f"{args.recipe.parent.name} is not built yet ({args.recipe} is missing).", file=sys.stderr)
        print("Download the latest Caduceus (Code -> Download ZIP) and try again.", file=sys.stderr)
        return 2
    recipe = json.loads(args.recipe.read_text())
    vpath = args.recipe.parent / "variants.json"
    stored = json.loads(vpath.read_text()) if vpath.is_file() else {"pool": [], "variants": {}}
    rel = recipe["release"]
    entry = rel.get("film_entry")
    base_flags = [f for f, m in b.RELEASE_FLAG_MODULES.items() if m in rel["modules"]]
    # A module whose source is gone (b.RETIRED_MODULES): the finished recipe still builds, new combinations do not.
    retired = [m for m in rel["modules"] if m in b.RETIRED_MODULES]
    if b.release_modules(rel["ux"], entry, [b.RELEASE_FLAG_MODULES[f] for f in base_flags])[0] != [m for m in rel["modules"] if m not in retired]:
        raise SystemExit(f"internal error: {args.recipe} does not match the builder's {entry} module list")

    # Current choices: the release's defaults, changed by the command-line options.
    choice = {f: f in base_flags for f in b.OPTIONAL_RELEASE_FLAGS}
    choice["color_creator"] = entry == CC_ENTRY
    # Releases up to v0.5.2-rc1 have no such option: their live view always shows Bloom.
    has_lv_bloom = "lv_bloom" in base_flags or any("lv_bloom" in k for k in stored["variants"])
    # With the button actions, IR swap is one of them: it starts off and is switched on the camera.
    ir_action = "ir_swap" in base_flags and "feature_btn_fn" in rel["modules"]
    # Lens Corr. draws its sign with the border module, so such a release has no combination without it.
    border_fixed = "border" in base_flags and bool(stored["variants"]) and all(
        "border" in k.partition(":")[2].split(",") for k in stored["variants"])
    if args.no_border and border_fixed:
        print(f"{rel['tag']} can't be built without photo borders: Lens Corr. needs them for its sign.", file=sys.stderr)
        print("Borders stay off until you pick one in the camera's menu. Nothing was built.", file=sys.stderr)
        return 2
    if (args.lv_bloom or args.no_lv_bloom) and not has_lv_bloom:
        print(f"{rel['tag']} has no live view Bloom option (its live view always shows Bloom).", file=sys.stderr)
        return 2
    turn_off = [f for f in ("video_rot", "xpan", "movie_log", "border", "crash_log", "panapring", "lv_bloom") if getattr(args, "no_" + f)]
    turn_on = [f for f in ("movie_4k_150", "xpan", "movie_log", "ir_swap", "panapring", "lv_bloom") if getattr(args, f)]
    given = args.art_only or turn_off or turn_on
    if args.art_only:
        choice["color_creator"] = False
    choice.update({f: False for f in turn_off})
    choice.update({f: True for f in turn_on})
    if not given and not args.yes and sys.stdin.isatty():
        print("Options (press Enter to keep the release's choice):")
        for key, question in QUESTIONS:
            if (key == "color_creator" and entry != CC_ENTRY) or (key == "lv_bloom" and not has_lv_bloom) \
                    or (key == "border" and border_fixed):
                continue
            if key == "ir_swap" and ir_action:
                question = "IR swap as a button action: starts off, only useful on infrared-converted cameras"
            choice[key] = ask(question, choice[key])
        print()

    want_entry = entry if choice["color_creator"] or entry != CC_ENTRY else ART_ENTRY
    fixed = [f for f in base_flags if f not in b.OPTIONAL_RELEASE_FLAGS]
    flags = [f for f in b.RELEASE_FLAG_MODULES if f in fixed or choice.get(f)]
    key = b.variant_key(want_entry, flags)
    base_key = b.variant_key(entry, base_flags)

    def cannot_build(reason: str) -> int:
        print(f"\nThis combination of options can't be built for {rel['tag']}: it does not fit in the camera's",
              file=sys.stderr)
        print(f"free patch space. ({reason})", file=sys.stderr)
        print("Nothing was built. Change one option, or run without options for the published release.", file=sys.stderr)
        return 2

    if key != base_key and key in stored.get("unavailable", {}):
        return cannot_build(stored["unavailable"][key])
    if key != base_key and key not in stored["variants"] and retired:
        print(f"{rel['tag']} has no stored build for these options, and the source of {', '.join(retired)} is no longer here.", file=sys.stderr)
        print("Run without options for the published release. Nothing was built.", file=sys.stderr)
        return 2
    if key != base_key and key not in stored["variants"] and not b.AS.exists():
        print(f"{args.recipe.parent.name} has no stored build for {key} and the MN10300 toolchain is missing,",
              file=sys.stderr)
        print("so it can't be built here. Run without options for the published release.", file=sys.stderr)
        return 2

    stock_path = find_stock(args.stock)
    if stock_path is None:
        print(f"Could not find {STOCK_NAME}.", file=sys.stderr)
        print("Put the official E-M10 IV v1.1 firmware in your Downloads folder, or pass --stock PATH.", file=sys.stderr)
        return 2

    def onoff(v: bool) -> str:
        return "on" if v else "off"
    print(f"Stock firmware: {stock_path}")
    print(f"Build: {rel['tag']}" + (" (the published release)" if key == base_key else " with your options"))
    if entry == CC_ENTRY:
        print(f"  Color Creator looks: {onoff(choice['color_creator'])}")
    print(f"  Vertical-video rotation: {onoff(choice['video_rot'])}")
    print(f"  4K at 150 Mbit/s: {onoff(choice['movie_4k_150'])}")
    print(f"  Photo borders: {onoff(choice['border'])}")
    print(f"  XPan and 21:9 photo formats: {onoff(choice['xpan'])}")
    print(f"  Log video in Muted: {onoff(choice['movie_log'])}")
    print(f"  Crash logger: {onoff(choice['crash_log'])}")
    if ir_action:
        print(f"  IR swap as a button action (starts off): {onoff(choice['ir_swap'])}")
    else:
        print(f"  IR swap: {onoff(choice['ir_swap'])}")
    print(f"  Panasonic aperture ring (camera-tested only with the DJI 15 mm): {onoff(choice['panapring'])}")
    if has_lv_bloom:
        print(f"  Bloom preview in live view: {onoff(choice['lv_bloom'])}")
    if choice["ir_swap"] and not ir_action:
        print("WARNING: IR swap is for infrared-converted cameras only. On a normal camera, red and blue swap.")
    print(f"Output: {args.out}")

    if args.out.exists() and not args.force:
        print(f"Output exists: {args.out} (use --force to replace)", file=sys.stderr)
        return 2
    if not args.yes and sys.stdin.isatty():
        try:
            go = input("\nBuild now? [Y/n] ").strip().lower()
        except EOFError:
            go = "n"
        if go not in ("", "y", "yes"):
            print("Nothing built.")
            return 1
    by_kind = load_stock(stock_path, cfg)
    custom = None
    if key != base_key and key not in stored["variants"]:  # no stored combination: build from source first
        tag = f"{rel['tag']}-custom"
        try:
            custom = b.build_release_spec(cfg, by_kind, tag, rel["ux"], rel["fw_version"], want_entry,
                                          [b.RELEASE_FLAG_MODULES[f] for f in flags],
                                          recipe.get("layout", "legacy"))
        except RuntimeError as exc:
            if not b.is_fit_error(exc):
                raise
            return cannot_build(str(exc))
    if args.out.exists():
        shutil.rmtree(args.out)

    if key == base_key:
        out = b.apply_release(cfg, by_kind, args.recipe, args.out)
    elif key in stored["variants"]:
        out = b.apply_release(cfg, by_kind, args.recipe, args.out, variant=key)
    else:  # an older recipe without this stored combination: built from source above
        spec, _rows, ux = custom
        spec["release"]["variant"] = key
        out = b._write_release_tree(cfg, by_kind, spec, args.out, tag=tag, fw_version=rel["fw_version"], ux=ux)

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
