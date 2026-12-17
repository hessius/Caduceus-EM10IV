"""Tier 1 #124: movie Log profile (opt-in build flag --movie-log).

In movie mode, picture mode Muted (0x9481 == 3) records with the firmware's own hidden
OM-Log movie mode (effect id 2001: log gamma 0x604f59a8, identity tone, picture params
zeroed) instead of Muted. Stills Muted and every other movie picture mode stay stock.

Current form: in-place 19 B rewrite of the single record +929 writer 0x6031c64e (Sec 2), no hook, no gate
(movie_log_inplace.s; port/docs/movie_log_bootloop.md). The old 5 B hook -> section gate -> ml_e (Sec 6 extension
0x6122bc00..0x6122c000) form is kept only for layout "legacy-frozen" so the v0.5.0-rc3 recipe still rebuilds
byte-identically; it was the rc3 boot-loop build (gate in the Sec 7 tail).
"""
from __future__ import annotations

from pathlib import Path

CODE_AT = 0x6122BC00          # Sec 6 ext window reserved for #124 (v0.5.0)
CODE_LIMIT = 0x6122C000


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    if helpers.get("layout") == "legacy-frozen":
        return _build_hooked(cfg, main_dec, helpers)      # rc3 recipe reproduction only (unsound placement)
    return _build_inplace(cfg, main_dec, helpers)


def _build_inplace(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    """In-place 19 B rewrite of the +929 writer (no hook/gate/other section): see movie_log_inplace.s."""
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["movie_log_hook"]
    site = int(hk["site"], 16)
    trig, mode = int(hk["trigger_pm"]), int(hk["mode"])
    if mode not in (1, 2) or not 0 <= trig < 100:
        raise RuntimeError(f"feature_movie_log: bad config trigger_pm={trig} mode={mode}")
    stock = bytes.fromhex(hk["inplace_stock_hex"])
    base = int(cfg["stock"]["main_base"], 16)
    if bytes(main_dec[site - base:site - base + len(stock)]) != stock:
        raise RuntimeError("feature_movie_log: +929 writer is not stock at 0x6031c64e")
    src = (Path(__file__).resolve().parent / "movie_log_inplace.s").read_text()
    clr_off = int(hk["inplace_clr"], 16) - site
    store_off = int(hk["inplace_store"], 16) - site
    src = src.replace(".text\n", f".text\n    .equ ML_TRIG_PM, {trig}\n    .equ ML_MODE, {mode}\n"
                      f"    .equ ML_CLR_OFF, {clr_off}\n    .equ ML_STORE_OFF, {store_off}\n", 1)
    blob, _out = assemble_asm(src, site, {}, audit=True)
    if len(blob) != 19:
        raise RuntimeError(f"feature_movie_log: in-place code is {len(blob)} B, expected 19")
    if (trig, mode) == (3, 2) and blob.hex() != hk["inplace_expected_hex"]:
        raise RuntimeError(f"feature_movie_log: assembled {blob.hex()} != analysed {hk['inplace_expected_hex']}")
    edits = [{
        "kind": "0x100",
        "addr": f"0x{site:08x}",
        "expect": stock.hex(),
        "new": blob.hex(),
        "why": f"feature_movie_log in-place +929 writer rewrite @ 0x6031c64e (19 B, no hook/gate): "
               f"movie pm {trig} -> +929 = {mode}",
    }]
    return {
        "name": "feature_movie_log",
        "edits": edits,
        "allowlisted_sites": [(site, site + len(blob))],
        "symbols": {},
    }


def _build_hooked(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["movie_log_hook"]
    site = int(hk["site"], 16)
    trig = int(hk["trigger_pm"])
    mode = int(hk["mode"])
    if mode not in (1, 2) or not 0 <= trig < 100:
        raise RuntimeError(f"feature_movie_log: bad config trigger_pm={trig} mode={mode}")
    src = (Path(__file__).resolve().parent / "movie_log.s").read_text()
    src = src.replace(".text\n", f".text\n    .equ ML_TRIG_PM, {trig}\n    .equ ML_MODE, {mode}\n", 1)
    syms = {"E140_ML_STORE": hk["store"], "E140_ML_RESUME": hk["resume"]}
    blob, out = assemble_asm(src, CODE_AT, syms, audit=True)
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(f"feature_movie_log overflowed {CODE_AT:#x}..{CODE_LIMIT:#x}: {len(blob)} B")
    base = int(cfg["stock"]["main_base"], 16)
    if bytes(main_dec[CODE_AT - base:CODE_AT - base + len(blob)]) != b"\xff" * len(blob):
        raise RuntimeError("feature_movie_log: code range is not erased flash")
    if bytes(main_dec[site - base:site - base + 5]).hex() != hk["stock_hex"]:
        raise RuntimeError("feature_movie_log: hook site not stock")
    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": out["ml_e"]}, audit=False)
    if len(jmp_blob) != 5:
        raise RuntimeError(f"expected 5 B movie-log hook jump, got {len(jmp_blob)}")
    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{CODE_AT:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_movie_log ml_e in Sec 6 ext ({len(blob)} B, ml_e=0x{out['ml_e']:08x}, "
                   f"movie pm {trig} -> +929 = {mode})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook +929 writer @ 0x6031c64e -> feature_movie_log ml_e",
        },
    ]
    return {
        "name": "feature_movie_log",
        "edits": edits,
        "allowlisted_sites": [(site, site + 5)],
        "symbols": {k: hex(v) for k, v in out.items()},
    }
