"""feature_look_curves (--look-curves): red, green and blue tone curves per look (port/docs/v0.5.4_look_curves.md), emulator-only.

One blob in the Section 1 extension (`reloc1`), no stock site: feature_gamma's gm_hook calls lc_find / lc_tables.
The split-toning helpers and their table are taken from gamma.s as text, so those numbers exist once.
"""
from __future__ import annotations

from pathlib import Path

HERE = Path(__file__).resolve().parent


def gamma_parts() -> str:
    g = (HERE.parent / "feature_gamma" / "gamma.s").read_text()
    code = "split_decode:\n" + g.split("\nsplit_decode:\n", 1)[1].split("\n/* split_resolve_axis(", 1)[0]
    table = "st_k_tbl:\n" + g.split("\nst_k_tbl:\n", 1)[1].split("\nsplit_tint_presets:", 1)[0]
    return f"\n{code}\n    .balign 4\nlc_data:\n{table}\n"


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    selected = set(helpers.get("selected_modules", ()))
    alloc = helpers.get("reloc1")
    if alloc is None or "feature_sec1_ext" not in selected:
        raise RuntimeError("feature_look_curves: needs feature_sec1_ext and layout v2")
    if not {"feature_gamma", "feature_sd_loader", "feature_caduceus"} <= selected:
        raise RuntimeError("feature_look_curves: needs feature_gamma, feature_sd_loader and feature_caduceus")
    base = int(cfg["stock"]["main_base"], 16)

    paths = '\n    .balign 4\nlc_path:\n    .asciz "C:\\\\EM10MOD\\\\CURVES.BIN"\nlc_mode:\n    .asciz "rb"\n    .balign 4\n'
    src = (HERE / "look_curves.s").read_text() + gamma_parts() + paths
    svc = cfg["services"]
    syms = {f"E140_{k.upper()}": svc[k] for k in ("fopen", "fread", "fclose")}
    asm = helpers["assemble_asm"]
    size = len(asm(src, alloc.start, syms, audit=False)[0])
    at = alloc.allocate("feature_look_curves", size, align=4)
    blob, sym = asm(src, at, syms, audit=False)
    code = blob[:sym["lc_data"] - at]
    for audit in ("audit_mn10300_code", "audit_forbidden_ext_forms", "audit_no_image_stores"):
        helpers[audit](code, at, "feature_look_curves")
    if len(blob) != size or main_dec[at - base:at - base + size] != b"\xff" * size:
        raise RuntimeError("feature_look_curves: Section 1 extension range is not free")

    edits = [{"kind": "0x100", "addr": f"0x{at:08x}", "expect": "ff" * size, "new": blob.hex(),
              "why": f"feature_look_curves: R/G/B curves per look, tables code in the Section 1 extension ({size} B)"}]
    return {"name": "feature_look_curves", "edits": edits, "allowlisted_sites": [],
            "symbols": {k: hex(sym[k]) for k in ("lc_find", "lc_tables", "lc_load", "lc_check")}}
