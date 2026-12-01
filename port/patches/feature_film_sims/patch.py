"""Stage 5 patch: Option A Color Creator film simulation pipeline (HSL + v4 CCM + Tone LUT)."""
from pathlib import Path


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    hk = cfg["hooks"]["dev_stage_gamma_hook"]
    site = int(hk["site"], 16)
    resume = int(hk["resume"], 16)
    svc = cfg["services"]
    ram = cfg["ram_slots"]

    # Proven Section 1 tail: 0x60210078..0x60210800 (1,928 B).
    # Leave 24B head guard (0x60210078..0x60210090) and >=32B tail guard (< 0x602107e0).
    cave_at = 0x60210090
    cave_limit = 0x602107E0

    s_path = Path(__file__).resolve().parent / "film_sims.s"
    syms = {
        "E140_GAMMA_STAGE": hk["callee"],
        "E140_HOOK_RESUME": hex(resume),
        "E140_LOOKS_PTR": ram["looks_buf_ptr_u32"],
        "E140_LOOKS_META": ram["looks_meta_u32"],
        "E140_APPLY_COUNT": ram["apply_count_u32"],
        "E140_SETTING_MGR": svc["setting_manager"],
        "E140_CCM_PACK": svc["ccm_pack"],
    }
    src_text = s_path.read_text()
    _, pre_syms = assemble_asm(src_text, cave_at, syms, audit=False)
    data_addr = pre_syms["data_start"]
    blob, out_syms = assemble_asm(
        src_text, cave_at, syms, code_ranges=[(cave_at, data_addr)], audit=True
    )
    if cave_at + len(blob) > cave_limit:
        raise RuntimeError(f"film_sims overflowed Section 1 tail: {len(blob)} B > {cave_limit - cave_at}")

    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    jmp_blob, _ = assemble_asm(jmp_src, site, {"tgt": out_syms["fs_hook"]}, audit=False)
    assert len(jmp_blob) == 5, f"expected 5B jmp32, got {len(jmp_blob)}: {jmp_blob.hex()}"

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{cave_at:08x}",
            "expect": ("ff" * len(blob)),
            "new": blob.hex(),
            "why": f"Stage 5 Option A film_sims pipeline in proven sec-1 tail (fs_apply=0x{out_syms['fs_apply']:08x})",
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jmp_blob.hex(),
            "why": "Hook dev_stage_list @ 0x603be46b -> sec-1 fs_hook before gamma_stage",
        },
    ]
    return {
        "name": "feature_film_sims",
        "edits": edits,
        "allowlisted_sites": [(site, site + 5)],
        "symbols": {k: hex(v) for k, v in out_syms.items()},
    }
