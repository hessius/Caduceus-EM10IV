"""Section 1 extension camera probe (DIAGNOSTIC, `--release <tag> --ux sec1_ext_probe`).

Design and how to read the result: port/docs/v0.5.2_sec1_ext_probe.md. On top of feature_sec1_ext it adds:

  1. a position-dependent pattern in every free word of 0x60210880..0x60220800 (no word is 0xFFFFFFFF);
  2. two early-use hooks at Sec 2 sites that released builds already hook. They call code in the extension
     directly, without a section gate, after a sentinel check made from the Sec 1 tail (missing -> stock path);
  3. a checker behind Setup -> Firmware (Sec 6 extension, rs_probe / space_probe window) that shows the result.
"""
from __future__ import annotations

import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
UNC = 0x40000000                   # cached -> uncached alias of the same DRAM
EXT_BASE = 0x60210800
XS_CODE = 0x60210810
HEAD_END = 0x60210880              # header + code, padded with 0xFF; pattern from here to the end
PAT_K = 0x35C93A5A                 # word = run address ^ PAT_K
TAIL_AT = 0x60210080
STATE_AT = 0x60210200              # own 32-B line in the Sec 1 tail, uncached access only
TAIL_LIMIT = STATE_AT
CHECK_AT = 0x6122BC40
CHECK_LIMIT = 0x6122C000
XS_RET = 0x53314558                # "XE1S"
XS_STUB_RET = 0x53315354
COPIED = 0xA272E474
LABEL_AT = 0x6121BFB0
SFX_AT = 0x6121BFC0


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    asm = helpers["assemble_asm"]
    audit = helpers["audit_mn10300_code"]
    base = int(cfg["stock"]["main_base"], 16)
    ext_end = int(cfg["hooks"]["sec1_end_imm"]["ext_end"], 16)
    sentinel = struct.pack("<4sIII", b"E14S", ext_end - EXT_BASE, ext_end, 1)
    edits, allow = [], []

    def stock(a, n):
        return bytes(main_dec[a - base:a - base + n])

    def put(addr, blob, why):
        if set(stock(addr, len(blob))) != {0xFF}:
            raise RuntimeError(f"feature_sec1_probe: {addr:#x} is not erased flash")
        edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": "ff" * len(blob), "new": blob.hex(),
                      "why": f"feature_sec1_probe {why} (DIAGNOSTIC)"})

    # 1) code in the extension + pattern
    xs, _ = asm((HERE / "sec1_ext.s").read_text(), XS_CODE,
                {"STATE_U": STATE_AT + UNC, "COPIED": COPIED, "XS_RET": XS_RET}, audit=True)
    stub_at = (XS_CODE + len(xs) + 3) & ~3
    stub = b"\xfc\xcc" + struct.pack("<I", XS_STUB_RET) + b"\xf0\xfc"     # mov imm32,d0 ; rets
    audit(stub, stub_at, "feature_sec1_probe@stub")
    code = xs.ljust(stub_at - XS_CODE, b"\xff") + stub
    if XS_CODE + len(code) > HEAD_END:
        raise RuntimeError(f"feature_sec1_probe: extension code overflow ({len(code)} B)")
    put(XS_CODE, code, "early-use code in the Sec 1 extension")
    head = (sentinel + code).ljust(HEAD_END - EXT_BASE, b"\xff")
    head_sum = sum(struct.unpack(f"<{len(head) // 4}I", head)) & 0xFFFFFFFF
    words = [a ^ PAT_K for a in range(HEAD_END, ext_end, 4)]
    if 0xFFFFFFFF in words or 0 in words:
        raise RuntimeError("feature_sec1_probe: pattern contains an erased/zero word")
    put(HEAD_END, struct.pack(f"<{len(words)}I", *words), "address pattern over the rest of the Sec 1 extension")

    # 2) early-use trampolines in the Sec 1 tail
    key, mono = cfg["hooks"]["art_effect_key_map"], cfg["hooks"]["art_lv_mono"]
    tail, tsym = asm((HERE / "sec1_tail.s").read_text(), TAIL_AT, {
        "KEY_ART": int(key["stock_art"], 16), "KEY_NON_ART": int(key["stock_non_art"], 16),
        "MONO_ONE": int(mono["ret_one"], 16), "MONO_RESUME": int(mono["resume"], 16),
        "EXT_HDR_U": EXT_BASE + UNC, "HDR_MAGIC": struct.unpack("<I", b"E14S")[0], "HDR_END": ext_end,
        "XS_EARLY": XS_CODE, "XS_RET": XS_RET, "STATE_U": STATE_AT + UNC}, audit=True)
    if TAIL_AT + len(tail) > TAIL_LIMIT:
        raise RuntimeError(f"feature_sec1_probe: Sec 1 tail code overflow ({len(tail)} B)")
    put(TAIL_AT, tail, "early-use trampolines in the Sec 1 tail")
    put(STATE_AT, bytes(32), "early-use state in the Sec 1 tail")

    # 3) checker in the Sec 6 extension
    chk, csym = asm((HERE / "checker.s").read_text(), CHECK_AT, {
        "EXT_HDR_U": EXT_BASE + UNC, "HEAD_END_U": HEAD_END + UNC, "EXT_END_U": ext_end + UNC,
        "HDR_MAGIC": struct.unpack("<I", b"E14S")[0], "HEAD_SUM": head_sum, "PAT_KU": PAT_K ^ 0xC0000000,
        "XS_STUB": stub_at, "XS_STUB_RET": XS_STUB_RET, "STATE_U": STATE_AT + UNC, "SX_LABEL": LABEL_AT,
        "SX_SFX": SFX_AT, "E140_FW_TEXT_SETTER": int(cfg["services"]["fw_text_setter"], 16)}, audit=False)
    audit(chk[:csym["SX_DATA"] - CHECK_AT], CHECK_AT, "feature_sec1_probe@checker")
    if CHECK_AT + len(chk) > CHECK_LIMIT:
        raise RuntimeError(f"feature_sec1_probe: checker overflow ({len(chk)} B)")
    put(CHECK_AT, chk, "Setup -> Firmware checker in the Sec 6 extension")

    # hooks
    fw = cfg["hooks"]["space_probe_fw_row"]
    for hk, insn, tgt, why in (
        (key, "jmp tgt", tsym["sx_key"], "effect_key_map -> sx_key"),
        (mono, "jmp tgt", tsym["sx_mono"], "is_lv_mono -> sx_mono"),
        (fw, "call tgt,[d2,d3,a2,a3],24", CHECK_AT, "Setup -> Firmware first version-row setter call -> sx_fw"),
    ):
        site, n = int(hk["site"], 16), int(hk["length"])
        if stock(site, n).hex() != hk["stock_hex"]:
            raise RuntimeError(f"feature_sec1_probe: {site:#x} not stock")
        new, _ = asm(f".am33_2\n.text\n.global _start\n_start:\n {insn}\n", site, {"tgt": tgt}, audit=False)
        if len(new) > n:
            raise RuntimeError(f"feature_sec1_probe: hook at {site:#x} is {len(new)} B, site has {n}")
        new += stock(site + len(new), n - len(new))
        edits.append({"kind": "0x100", "addr": f"0x{site:08x}", "expect": hk["stock_hex"], "new": new.hex(),
                      "why": f"{why} (feature_sec1_probe, DIAGNOSTIC)"})
        allow.append((site, site + n))
    return {"name": "feature_sec1_probe", "edits": edits, "allowlisted_sites": allow,
            "symbols": {"sx_key": hex(tsym["sx_key"]), "sx_mono": hex(tsym["sx_mono"]), "sx_fw": hex(CHECK_AT),
                        "sx_early_state": hex(STATE_AT), "sx_state": hex(csym["SX_STATE"])}}
