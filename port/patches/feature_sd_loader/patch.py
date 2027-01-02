"""Stage 4 patch: SD card C:\\EM10MOD\\LOOKS.BIN loader + opt-in DEBUG.TXT->CADLOG.TXT logger."""
from __future__ import annotations

from pathlib import Path


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["appevent_any"]
    site = int(hk["site"], 16)
    resume = int(hk["resume"], 16)
    svc = cfg["services"]
    ram = cfg["ram_slots"]
    selected = helpers.get("selected_modules", ())
    enable_diag = int("feature_boot_diag" in selected)
    enable_crash = int("feature_crash_log" in selected)

    # Proven Section 3 tail: 0x605b18c0..0x605b2000 (1,856 B).
    # Keep 0x605b18c0..0x605b1900 (64 B) and >=16 B end as FF guards.
    cave_at = 0x605b1900
    cave_limit = 0x605b1FF0

    s_path = Path(__file__).resolve().parent / "sd_loader.s"
    syms = {
        "E140_APPEVENT_RESUME": hex(resume),
        "E140_COPIED": ram["copied_bitmask"],
        "E140_MEDIA_STATUS": ram["media_status_sd"],
        "E140_HLS_TID": ram["hls_tid"],
        "E140_P_HANDLE": ram["p_handle_u16"],
        "E140_P_BASE": ram["p_base"],
        "E140_P_POOL1_LO": ram["p_pool1_lo"],
        "E140_P_POOL1_HI": ram["p_pool1_hi"],
        "E140_P_MAGIC": ram["p_magic"],
        "E140_GET_TID": svc["get_tid"],
        "E140_MALLOC": svc["malloc"],
        "E140_FREE": svc["free"],
        "E140_FOPEN": svc["fopen"],
        "E140_FCLOSE": svc["fclose"],
        "E140_FWRITE": svc["fwrite"],
        "E140_FREAD": svc["fread"],
        "E140_FTELL": svc["ftell"],
        "E140_FSEEK": svc["fseek"],
        "ENABLE_LOOK_CURVES": int("feature_look_curves" in selected),
        "E140_LC_LOAD": helpers.get("symbols", {}).get("lc_load", "0"),
        "E140_LC_CHECK": helpers.get("symbols", {}).get("lc_check", "0"),
        "ENABLE_BOOT_DIAG": enable_diag,
        "ENABLE_DEBUG_LOG": int("feature_debug_log" in selected),
        "E140_DL_LOOKS": helpers.get("symbols", {}).get("dl_looks", "0"),
        "E140_DL_CURVES": helpers.get("symbols", {}).get("dl_curves", "0"),
        "ENABLE_CRASH_LOG": enable_crash,
        "E140_CL_FIRST": "0x61228c00",
        "ENABLE_SELFTEST": int("feature_selftest" in selected),
        "E140_ST_RUN": helpers.get("symbols", {}).get("st_run", "0"),
        "ENABLE_TRACE": int("feature_trace" in selected),
        "E140_TR_RAW": helpers.get("symbols", {}).get("tr_raw", "0"),
        "E140_TR_FLUSH": helpers.get("symbols", {}).get("tr_flush_stub", "0"),
        "ENABLE_PLAY": int("feature_play" in selected),
        "E140_PL_START": helpers.get("symbols", {}).get("pl_start_stub", "0"),
        "ENABLE_USB_LIVE": int("feature_usb_live" in selected),
        "E140_UL_PROBE": helpers.get("symbols", {}).get("ul_probe_stub", "0"),
        "ENABLE_BUTTON_PICKERS": int("feature_button_picture_mode" in selected),
        "ENABLE_BOOT_REFRESH": int("feature_boot_refresh" in selected),
        "E140_BL_DONE": helpers.get("symbols", {}).get("bl_done", "0"),
    }
    # First get symbol offset of strings_start so opcode audit only inspects instructions
    _, pre_syms = assemble_asm(s_path.read_text(), cave_at, syms, audit=False)
    str_addr = pre_syms["strings_start"]
    blob, out_syms = assemble_asm(
        s_path.read_text(), cave_at, syms, code_ranges=[(cave_at, str_addr)], audit=True
    )
    if cave_at + len(blob) > cave_limit:
        raise RuntimeError(f"sd_loader overflowed Section 3 tail: {len(blob)} B > {cave_limit - cave_at}")

    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n nop\n nop\n nop\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": out_syms["sd_hook"]}, audit=False)
    assert len(jmp_blob) == 8

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{cave_at:08x}",
            "expect": ("ff" * len(blob)),
            "new": blob.hex(),
            "why": f"SD LOOKS.BIN v3/v4 loader + heap state P + opt-in CADLOG logger in proven sec-3 tail ({len(blob)} B)",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook appevent_any (0x602d70a6) -> sd_hook (boot auto-load)",
        },
    ]
    p_handle = int(cfg["ram_slots"]["p_handle_u16"], 16)
    return {
        "name": "feature_sd_loader",
        "edits": edits,
        "allowlisted_sites": [(site, site + 8)],
        "fixed_ram": [(p_handle, p_handle + 2)],
        "symbols": {k: hex(v) for k, v in out_syms.items()},
    }
