"""Patch-space camera probe, early ranges only (DIAGNOSTIC build flag --space-probe-early).

Same as feature_space_probe (port/patches/feature_space_probe/patch.py) without the Sec 6 rest
(0x6122c000..0x612c7000): probes the reset-head copy tail, the Sec 1 extension and the Sec 7 extension.
The fallback build if the full probe does not boot. Label "B?1?7?6-".
"""
from __future__ import annotations

import importlib.util
from pathlib import Path

_p = Path(__file__).resolve().parent.parent / "feature_space_probe" / "patch.py"
_spec = importlib.util.spec_from_file_location("e140_patch_feature_space_probe_impl", _p)
_impl = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_impl)


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    res = _impl.build(cfg, main_dec, {**helpers, "space_probe_early": True})
    res["name"] = "feature_space_probe_early"
    return res
