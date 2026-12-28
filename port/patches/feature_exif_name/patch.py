"""Still-capture EXIF look name (feature_exif_name, build option --exif-name, default on in layout v2).

Hooks cap_exif_setup's copyright-enable getter call at 0x60310cb4 (Sec 2, through a section gate)
and tags ImageDescription (0x010E, cap+1448, 32 B NUL-padded: the plain look name) and UserComment
(0x9286, cap+1668, "Caduceus <version>|<name>|<recipe>" space-padded to cap+1784, 117 characters) in
both JPEG and ORF for active ART and Color Creator looks when cap+24045 matches prop 0x9481. Code sits
in the v2 Sec 6 ext reloc window. The version comes from the build: the release tag without its "v", or
"<fw version>-dev" in a build without a tag. Recipe format: port/docs/v0.5.2_exif_recipe.md section 7.
"""
from __future__ import annotations

import re
import struct
from pathlib import Path

CTX_BEFORE = (0x60310CAE, "2cf15e900004")   # mov 24305,d0; mov 0,a0; clr d1
CTX_AFTER = (0x60310CBB, "a000c8225c08")    # cmp 0,d0; beq 0x60310cdf; mov (8,sp),a0
TAG_IMGDESC = (0x604DC780, (0x010E, 2, 32, 0x5A8))
TAG_USERCMT = (0x604DC96C, (0x9286, 7, 125, 0x67C))
UC_FILL_ADDR = 0x6030F68E
UC_FILL_HEX = "248406"                      # mov 1668,a0

UC_CHARS = 117                              # UserComment 125 B minus the 8-byte character code
VERSION_MAX = 24                            # longer tags are cut
# Longest recipe: every item present, every value at its widest, every row overriding the look
WORST_RECIPE = "Gr3* Gl3.5* Ha5r* Bd-5 St11+5* Ht11+5* Sh-5* Nf-2*"


def version_text(helpers: dict) -> str:
    """'v0.5.2-test1' -> '0.5.2-test1'; without a release tag '<fw version>-dev'."""
    tag = helpers.get("release_tag")
    text = tag.removeprefix("v") if tag else f"{helpers.get('version', '0.1')}-dev"
    text = text[:VERSION_MAX].rstrip("-._")
    if not re.fullmatch(r"[A-Za-z0-9._-]+", text):
        raise RuntimeError(f"feature_exif_name: version {text!r} has characters outside [A-Za-z0-9._-]")
    if len(f"Caduceus {text}|{'x' * 15}|{WORST_RECIPE}") > UC_CHARS:
        raise RuntimeError(f"feature_exif_name: version {text!r} leaves too little room for the recipe")
    return text


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    reloc = helpers.get("reloc")
    if reloc is None:
        raise RuntimeError(
            "feature_exif_name: not free in this layout (needs layout v2 + feature_sec6_ext)"
        )
    resolve = helpers.get("symbols", {}).get("resolve_look")
    if not resolve:
        raise RuntimeError("feature_exif_name requires feature_caduceus (missing resolve_look symbol)")

    base = int(cfg["stock"]["main_base"], 16)

    def stock(a: int, n: int) -> str:
        return bytes(main_dec[a - base : a - base + n]).hex()

    hk = cfg["hooks"]["exif_name"]
    site = int(hk["site"], 16)
    if stock(site, 7) != hk["stock_hex"]:
        raise RuntimeError(f"feature_exif_name: site {hk['site']} is not stock")
    for a, h in (CTX_BEFORE, CTX_AFTER):
        if stock(a, len(h) // 2) != h:
            raise RuntimeError(f"feature_exif_name: context at {a:#x} not stock")
    for addr, want in (TAG_IMGDESC, TAG_USERCMT):
        got = struct.unpack("<HHII", bytes.fromhex(stock(addr, 12)))
        if got != want:
            raise RuntimeError(f"feature_exif_name: EXIF tag table at {addr:#x} mismatch {got} != {want}")
    if stock(UC_FILL_ADDR, 3) != UC_FILL_HEX:
        raise RuntimeError(f"feature_exif_name: usercomment_fill at {UC_FILL_ADDR:#x} not stock")

    syms = {
        "E140_PROP_GETTER": int(cfg["services"]["prop_getter"], 16),
        "E140_PROP_PICMODE_KEY": int(cfg["ui"]["prop_picmode_key"], 16),
        "E140_PROP_COPYRIGHT_KEY": 0x5EF1,
        "E140_RESOLVE_LOOK": resolve,
        "E140_EXIF_RESUME": int(hk["resume"], 16),
        "E140_PROP_VIVID_KEY": 0xE909,          # Color Creator Vividness (sid 618)
        "E140_PROP_HIGHLIGHT_KEY": 0x3719,      # Highlight (sid 383)
        "E140_PROP_SHADOW_KEY": 0x3739,         # Shadow (sid 384)
    }
    # An item is printed only when its feature is in the build; the effective values come from the same
    # helpers the develop path uses (feature_art_ux, feature_gamma).
    sel, core = helpers.get("selected_modules", set()), helpers.get("symbols", {})
    ux = "feature_art_ux" in sel
    for flag, on, need in (
        ("ENABLE_GRAIN", ux and "feature_grain" in sel, {"E140_UX_GRAIN": "ux_grain_level"}),
        ("ENABLE_HALATION", ux and "feature_halation" in sel, {"E140_UX_GLOW": "ux_glow_read",
                                                               "E140_UX_HALO": "ux_halo_read"}),
        ("ENABLE_BORDER", ux and "feature_border" in sel, {"E140_UX_BORDER": "ux_border_level"}),
        ("ENABLE_SPLIT", "feature_gamma" in sel, {"E140_SPLIT_RESOLVE": "split_resolve_axis",
                                                  "E140_SPLIT_DECODE": "split_decode"}),
        ("ENABLE_SHARP", "feature_sharp_off" in sel, {}),
        ("ENABLE_NF", "feature_nf_look" in sel, {}),
    ):
        syms[flag] = int(on)
        if on:
            missing = [v for v in need.values() if v not in core]
            if missing:
                raise RuntimeError(f"feature_exif_name: {flag} needs symbols {missing}")
            syms.update({k: core[v] for k, v in need.items()})
    src = (Path(__file__).resolve().parent / "exif_name.s").read_text()
    version = version_text(helpers)
    if src.count("EX_VERSION_TEXT") != 1:
        raise RuntimeError("feature_exif_name: exif_name.s must hold EX_VERSION_TEXT once")
    src = src.replace("EX_VERSION_TEXT", f'"{version}"')
    sized, pre = assemble_asm(src, 0x61225000, syms, audit=False)
    code_len = pre["ex_code_end"] - 0x61225000
    code_at = reloc.allocate("feature_exif_name", len(sized))
    blob, out = assemble_asm(
        src, code_at, syms, code_ranges=[(code_at, code_at + code_len)], audit=True
    )
    if len(blob) != reloc.placements[-1].size:
        raise RuntimeError(f"feature_exif_name size changed at relocated base: {len(blob)} B")
    if "audit_forbidden_ext_forms" in helpers:
        helpers["audit_forbidden_ext_forms"](blob[:code_len], code_at, "feature_exif_name")

    jmp, _ = assemble_asm(
        ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n",
        site,
        {"tgt": out["ex_get"]},
        audit=False,
    )
    if len(jmp) != 5:
        raise RuntimeError(f"feature_exif_name: expected a 5 B jmp, got {len(jmp)}")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{code_at:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_exif_name code ({len(blob)} B, ex_get=0x{out['ex_get']:08x}, version {version})",
        },
        {
            "kind": "0x100",
            "addr": hk["site"],
            "expect": hk["stock_hex"],
            "new": (jmp + b"\xcb\xcb").hex(),
            "why": f"cap_exif_setup copyright getter {hk['site']} -> ex_get (write EXIF ImageDescription + UserComment)",
        },
    ]
    return {
        "name": "feature_exif_name",
        "edits": edits,
        "allowlisted_sites": [(site, site + 7)],
        "symbols": {"exif_name." + k: hex(v) for k, v in out.items()},
    }
