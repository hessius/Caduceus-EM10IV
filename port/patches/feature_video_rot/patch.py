"""Tier 1 #125: vertical video — orientation -> MOV video tkhd matrix (opt-in build flag --video-rot).

Three hooks (REC_START / REC_FREE dispatch in Sec 2, video tkhd serialiser in Sec 7), code in the
Sec 6 extension 0x6122b400..0x6122b500 (claimed with the v0.4.x integrator); all three sites go
through section_gate.py templates. See port/docs/video_rotation.md.
"""
import struct
from pathlib import Path

CODE_AT = 0x6122B400
CODE_LIMIT = 0x6122B500

# Stock getter bytes 0x6006d167..0x6006d187 (mute 0x6203c89c / state 0x6203c8a0 / table 0x61b21834).
GETTER_HEX = "fca49cc80362a001c813fca4a0c80362fcdc3418b261e0f480ca048001de0000"


def _latch_evidence(main_dec: bytes, base: int, latch: int) -> None:
    """Fail the build unless the latch byte still looks unused in the stock image: no 32-bit literal
    naming it (or its neighbour byte) at any byte offset in any address alias."""
    for t in (latch, latch + 1):
        for hi in range(0, 0x100, 0x20):
            v = (t & 0x1FFFFFFF) | (hi << 24)
            i = main_dec.find(struct.pack("<I", v))
            if i >= 0:
                raise RuntimeError(f"feature_video_rot: latch alias {v:#x} referenced at {base + i:#x}")


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    base = int(cfg["stock"]["main_base"], 16)
    vr = cfg["hooks"]["video_rot"]
    hks = {k: cfg["hooks"][k] for k in ("video_rot_start_hook", "video_rot_free_hook", "video_rot_mat_hook")}
    latch = int(vr["latch"], 16)
    getter = int(vr["getter"], 16)

    def at(a, n):
        return bytes(main_dec[a - base:a - base + n])

    if at(getter, len(GETTER_HEX) // 2).hex() != GETTER_HEX:
        raise RuntimeError("feature_video_rot: orientation getter bytes are not stock")
    for name, hk in hks.items():
        site = int(hk["site"], 16)
        if at(site, int(hk["length"])).hex() != hk["stock_hex"]:
            raise RuntimeError(f"feature_video_rot: {name} site {site:#x} not stock")
    _latch_evidence(main_dec, base, latch)

    s, f, m = hks["video_rot_start_hook"], hks["video_rot_free_hook"], hks["video_rot_mat_hook"]
    syms = {
        "E140_ORIENT": getter,
        "E140_ROT_LATCH": latch,
        "E140_REC_START_FN": s["callee"],
        "E140_REC_START_RET": s["resume"],
        "E140_REC_FREE_FN": f["callee"],
        "E140_REC_FREE_RET": f["resume"],
        "E140_MAT_RET": m["resume"],
    }
    src = (Path(__file__).resolve().parent / "rot.s").read_text()
    blob, out = assemble_asm(src, CODE_AT, syms, audit=True)
    if CODE_AT + len(blob) > CODE_LIMIT:
        raise RuntimeError(f"video_rot overflowed {CODE_AT:#x}..{CODE_LIMIT:#x}: {len(blob)} B")
    if at(CODE_AT, len(blob)) != b"\xff" * len(blob):
        raise RuntimeError("feature_video_rot: code range is not erased flash")

    edits = [{
        "kind": "0x100",
        "addr": f"0x{CODE_AT:08x}",
        "expect": "ff" * len(blob),
        "new": blob.hex(),
        "why": (f"feature_video_rot stubs in Sec 6 ext ({len(blob)} B, rot_start=0x{out['rot_start']:08x}, "
                f"rot_free=0x{out['rot_free']:08x}, rot_mat=0x{out['rot_mat']:08x}, latch=0x{latch:08x})"),
    }]
    allow = []
    jmp_src = ".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n"
    for hk, tgt, label in ((s, "rot_start", "REC_START dispatch"), (f, "rot_free", "REC_FREE dispatch"),
                           (m, "rot_mat", "video tkhd serialiser")):
        site, n = int(hk["site"], 16), int(hk["length"])
        jb, _ = assemble_asm(jmp_src, site, {"tgt": out[tgt]}, audit=False)
        if len(jb) != 5:
            raise RuntimeError(f"expected 5 B jmp at {site:#x}, got {len(jb)}")
        jb += b"\xcb" * (n - 5)          # nop pad (mat site: 6 B)
        edits.append({
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": hk["stock_hex"],
            "new": jb.hex(),
            "why": f"Hook {label} @ 0x{site:08x} -> feature_video_rot {tgt}",
        })
        allow.append((site, site + n))
    return {
        "name": "feature_video_rot",
        "edits": edits,
        "allowlisted_sites": allow,
        "symbols": {k: hex(v) for k, v in out.items()},
    }
