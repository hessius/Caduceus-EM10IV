"""Global OSD GetString (#100) + Option B 3 Independent ART Sliders (extended Section 6).

1. Hooks E140 global osd_string_get (0x60d0c550 -> osd_str_hook) so quick menu
   and all localized OSD surfaces show LOOKS.BIN names across the 16 base ART
   filters (with active variation I/II/III resolved via lock-free prop 0x44c1),
   plus Grain / Halation sub-menu titles and value labels. 100% stock fallback
   when LOOKS.BIN is absent.
2. Enables sid 461 (Grain: Look / Off / Low / Med / High via prop 0xdd61) and
   sid 463 (Halation: Look / Off / Low / Med / High via prop 0xdd71) across ALL
   31 ART slots in both E140 ART left-sidebar tables (0x60fbb644 & 0x60fbcf14),
   persisting independently when switching Film Sim / Grain / Halation.
3. Exports ux_grain_level, ux_hl_should_run, ux_hl_weight, ux_hl_stage in
   extended Section 6 (0x6121d000..0x6121f000) for feature_grain,
   feature_halation, and feature_halation_cpu.
"""
from pathlib import Path
import struct

UX_CODE_AT = 0x6121D000
UX_CODE_LIMIT = 0x6121F000  # 8 KiB in extended Section 6 (0x6121c000..0x6122c000)

LANG_BANK_GET = 0x60D0C567
C11_RET = 0x603ADCC7
PROP_GRAIN_KEY = 0xDD61  # sid 461 (0=Look, 1=Off, 2=Low, 3=Med, 4=High)
PROP_HAL_KEY = 0xDD71    # sid 463 (0=Look, 1=Off, 2=Low, 3=Med, 4=High)
SID_GRAIN = 461
SID_HALATION = 463

ART_SUBMENU_TABLES = (
    ("tbl1", 0x60FBB644),
    ("tbl2", 0x60FBCF14),
)

# Stock sub1 / sub2 values at (+8, +12) across slots 0..30 (entry stride 28 B)
STOCK_SUBS = {
    6: (461, 463),
    7: (887, 889),
    17: (888, 890),
}


def _make_jmp_pad(assemble_asm, site: int, target: int, length: int) -> bytes:
    nops = "nop\n" * (length - 5)
    src = f".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n {nops}"
    blob, _ = assemble_asm(src, site, {"tgt": target}, audit=False)
    if len(blob) != length:
        raise RuntimeError(f"Expected {length}B jmp+nop at 0x{site:08x}, got {len(blob)}B")
    return blob


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    syms = helpers.get("symbols", {})
    if "p_get" not in syms:
        raise RuntimeError("feature_art_ux requires feature_sd_loader symbol p_get")

    selected = helpers.get("selected_modules", set())
    svc = cfg["services"]
    ui = cfg["ui"]
    hk = cfg["hooks"]["osd_string_get_hook"]
    site = int(hk["site"], 16)
    length = int(hk["length"])

    asm_syms = {
        "E140_P_GET": syms["p_get"],
        "E140_LANG_BANK_GET": LANG_BANK_GET,
        "E140_OSD_STR_RESUME": site + length,
        "E140_PROP_GETTER": svc["prop_getter"],
        "E140_PROP_ART_VAR_KEY": ui["prop_art_var_key"],
        "E140_PROP_GRAIN_KEY": PROP_GRAIN_KEY,
        "E140_PROP_HAL_KEY": PROP_HAL_KEY,
        "E140_C11_RET": C11_RET,
        "ENABLE_GRAIN": int("feature_grain" in selected),
        "ENABLE_HALATION_CPU": int("feature_halation_cpu" in selected),
    }

    src = (Path(__file__).resolve().parent / "art_ux.s").read_text()
    _, pre = assemble_asm(src, UX_CODE_AT, asm_syms, audit=False)
    data_start = pre.get("data_start", UX_CODE_AT + len(pre))
    blob, out = assemble_asm(
        src,
        UX_CODE_AT,
        asm_syms,
        code_ranges=[(UX_CODE_AT, data_start)],
        audit=True,
    )
    if "audit_forbidden_ext_forms" in helpers:
        helpers["audit_forbidden_ext_forms"](
            blob[: data_start - UX_CODE_AT], UX_CODE_AT, "feature_art_ux"
        )
    if UX_CODE_AT + len(blob) > UX_CODE_LIMIT:
        raise RuntimeError(
            f"feature_art_ux overflow: {len(blob)} B > {UX_CODE_LIMIT - UX_CODE_AT} B"
        )

    jmp_blob = _make_jmp_pad(assemble_asm, site, out["osd_str_hook"], length)
    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{UX_CODE_AT:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_art_ux OSD GetString + 3-slider helpers in extended Sec 6 ({len(blob)} B)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook global osd_string_get (0x60d0c550) -> osd_str_hook (#100)",
        },
    ]
    allowlisted = [(site, site + length)]

    # Enable sid 461 (Grain) + sid 463 (Halation) across all 31 ART slots in both sidebar tables
    sub_new = struct.pack("<II", SID_GRAIN, SID_HALATION).hex()
    for tbl_name, tbl_base in ART_SUBMENU_TABLES:
        for slot in range(31):
            exp_s1, exp_s2 = STOCK_SUBS.get(slot, (0xFFFFFFFF, 0xFFFFFFFF))
            exp_hex = struct.pack("<II", exp_s1, exp_s2).hex()
            if exp_hex == sub_new:
                continue
            addr = tbl_base + slot * 28 + 8
            edits.append({
                "kind": "0x100",
                "addr": f"0x{addr:08x}",
                "expect": exp_hex,
                "new": sub_new,
                "why": f"ART sidebar {tbl_name}[{slot}] -> Grain(461) + Halation(463)",
            })
            allowlisted.append((addr, addr + 8))

    return {
        "name": "feature_art_ux",
        "edits": edits,
        "allowlisted_sites": allowlisted,
        "symbols": {
            "osd_str_hook": hex(out["osd_str_hook"]),
            "ux_grain_level": hex(out["ux_grain_level"]),
            "ux_hl_should_run": hex(out["ux_hl_should_run"]),
            "ux_hl_weight": hex(out["ux_hl_weight"]),
            "ux_hl_stage": hex(out["ux_hl_stage"]),
        },
    }
