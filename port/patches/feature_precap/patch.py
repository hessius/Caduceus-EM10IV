"""Pre-capture frames in Silent Sequential H (ported from Caduceus-EM10II)."""
from __future__ import annotations

import os
import shutil
import struct
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent

VTABLE_HOOKS = (
    (0x60B3A82C, 0x6092C598, "seq_frame_done_cb", "CmpSqp_SequencePartsBase::vtable frame_done"),
    (0x60B3B8D0, 0x609491CE, "seq_take_fail_cb",  "CmpSqp_SequencePartsBase::vtable take_fail"),
    (0x60B3A830, 0x6092C7D2, "seq_take_end_cb",   "CmpSqp_SequencePartsBase::vtable take_end"),
    (0x60B3B5F0, 0x6094E7A6, "seq_cont_req_cb",   "CmpSqp_SequencePartsBase::vtable TakePicContinueReq"),
    (0x60B3B4B0, 0x6093D9C0, "seq_tkpc_done_cb",  "CmpSqp_SequencePartsBase::vtable TakePictureCont"),
    (0x60B3B4A4, 0x6093D56B, "seq_tkp_done_cb",   "CmpSqp_SequencePartsBase::vtable TakePicture"),
)


KEY_EVENT_SITE = 0x60116CAA
KEY_EVENT_STOCK = bytes.fromhex("fca9ecba72a2")


def _find_gcc() -> tuple[str, str, str]:
    candidates = [
        Path("/Users/jbierling/.cline/data/workspaces/chat/fovea/toolchain/install/bin"),
        HERE.parents[3] / "fovea" / "toolchain" / "install" / "bin",
    ]
    for d in candidates:
        gcc = d / "mn10300-elf-gcc"
        if gcc.is_file():
            return str(gcc), str(d / "mn10300-elf-objcopy"), str(d / "mn10300-elf-nm")
    gcc_path = shutil.which("mn10300-elf-gcc")
    if gcc_path:
        d = Path(gcc_path).parent
        return str(gcc_path), str(d / "mn10300-elf-objcopy"), str(d / "mn10300-elf-nm")
    raise RuntimeError("feature_precap: mn10300-elf-gcc not found")


def _compile_at(base_addr: int) -> tuple[bytes, dict[str, int], int]:
    gcc, objcopy, nm = _find_gcc()
    with tempfile.TemporaryDirectory() as tmp:
        td = Path(tmp)
        ld_path = td / "link.ld"
        ld_path.write_text(
            f"FW_MALLOC          = 0x60022782;\n"
            f"FW_FREE            = 0x600227B4;\n"
            f"FW_TASK_SLEEP      = 0x60051A35;\n"
            f"FW_TASK_CREATE     = 0x60051D66;\n"
            f"FW_CACHE_LOCK      = 0x6006A932;\n"
            f"FW_DCACHE_FLUSH    = 0x60066593;\n"
            f"FW_CACHE_UNLOCK    = 0x6006A97B;\n"
            f"FW_IRQ_OFF         = 0x60054D97;\n"
            f"FW_IRQ_RESTORE     = 0x60054DC0;\n"
            f"FW_PSW_GET         = 0x60054DC7;\n"
            f"FW_PROP_LOOKUP     = 0x6005D922;\n"
            f"FW_BUF_FREE        = 0x6082864B;\n"
            f"FW_SEQ_SEND_REC    = 0x6094870E;\n"
            f"FW_KEY_INJECT      = 0x60116CAA;\n"
            f"FW_KEY_INJECT_REST = 0x60116CB0;\n"
            f"FW_KEY_READ        = 0x60116927;\n"
            f"FW_SEQ_FRAME_DONE  = 0x6092C598;\n"
            f"FW_SEQ_TAKE_FAIL   = 0x609491CE;\n"
            f"FW_SEQ_TAKE_END    = 0x6092C7D2;\n"
            f"FW_SEQ_CONT_REQ    = 0x6094E7A6;\n"
            f"FW_SEQ_TKPC_DONE   = 0x6093D9C0;\n"
            f"FW_SEQ_TKP_DONE    = 0x6093D56B;\n"
            f"SECTIONS {{\n"
            f"  . = 0x{base_addr:08x};\n"
            f"  .text : {{ *(.text*) }}\n"
            f"  . = ALIGN(4);\n"
            f"  __text_end = .;\n"
            f"  .rodata : {{ *(.rodata*) }}\n"
            f"  .data : {{ *(.data*) }}\n"
            f"  . = ALIGN(4);\n"
            f"}}\n"
        )
        elf = td / "precap.elf"
        bin_path = td / "precap.bin"
        cmd = [
            gcc,
            "-Os",
            "-ffreestanding",
            "-nostdlib",
            "-fno-builtin",
            "-fno-common",
            "-fno-leading-underscore",
            "-fomit-frame-pointer",
            "-Wall",
            "-Werror",
            "-T",
            str(ld_path),
            "-Wl,--build-id=none",
            str(HERE / "glue.s"),
            str(HERE / "precap.c"),
            "-o",
            str(elf),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"feature_precap gcc failed:\n{res.stderr}\n{res.stdout}")

        subprocess.run([objcopy, "-O", "binary", str(elf), str(bin_path)], check=True)
        blob = bin_path.read_bytes()

        nm_res = subprocess.run([nm, "-n", str(elf)], capture_output=True, text=True, check=True)
        syms: dict[str, int] = {}
        for line in nm_res.stdout.splitlines():
            parts = line.split()
            if len(parts) >= 3:
                syms[parts[2]] = int(parts[0], 16)
        text_end = syms.get("__text_end", base_addr + len(blob))
        return blob, syms, text_end


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    alloc = helpers.get("reloc1")
    if alloc is None:
        raise RuntimeError("feature_precap: needs feature_sec1_ext and layout v2")
    if "feature_btn_fn" not in helpers.get("selected_modules", ()):
        raise RuntimeError("feature_precap: needs feature_btn_fn")

    base = int(cfg["stock"]["main_base"], 16)

    def stock(addr: int, n: int) -> bytes:
        return bytes(main_dec[addr - base : addr - base + n])

    probe_at = (alloc.cursor + 15) & ~15
    probe_blob, _, _ = _compile_at(probe_at)
    at = alloc.allocate("feature_precap", len(probe_blob), align=16)
    blob, syms, text_end = _compile_at(at)
    if len(blob) > len(probe_blob):
        raise RuntimeError(f"feature_precap: size grew after relocation ({len(blob)} > {len(probe_blob)})")

    code_len = text_end - at
    helpers["audit_mn10300_code"](blob[:code_len], at, "feature_precap")
    helpers["audit_forbidden_ext_forms"](blob[:code_len], at, "feature_precap")
    helpers["audit_no_image_stores"](blob[:code_len], at, "feature_precap")

    if stock(at, len(blob)) != b"\xff" * len(blob):
        raise RuntimeError("feature_precap: Section 1 extension range is not free")

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{at:08x}",
            "expect": "ff" * len(blob),
            "new": blob.hex(),
            "why": f"feature_precap: pre-capture engine + adapters in Sec 1 ext ({len(blob)} B)",
        }
    ]
    allowlisted = []
    for slot_addr, expected, sym_name, why in VTABLE_HOOKS:
        exp_bytes = struct.pack("<I", expected)
        actual = stock(slot_addr, 4)
        if actual != exp_bytes:
            raise RuntimeError(
                f"feature_precap: {why} @{slot_addr:#x} stock {actual.hex()} != {exp_bytes.hex()}"
            )
        edits.append(
            {
                "kind": "0x100",
                "addr": f"0x{slot_addr:08x}",
                "expect": exp_bytes.hex(),
                "new": struct.pack("<I", syms[sym_name]).hex(),
                "why": f"feature_precap: {why} -> {sym_name}",
            }
        )
        allowlisted.append((slot_addr, slot_addr + 4))

    # Key-event sender: jmp to key_event_cb, which replays the replaced movbu.
    actual = stock(KEY_EVENT_SITE, 6)
    if actual != KEY_EVENT_STOCK:
        raise RuntimeError(f"feature_precap: key sender @{KEY_EVENT_SITE:#x} stock {actual.hex()}")
    jmp = b"\xdc" + struct.pack("<i", syms["key_event_cb"] - KEY_EVENT_SITE) + b"\xcb"
    edits.append(
        {
            "kind": "0x100",
            "addr": f"0x{KEY_EVENT_SITE:08x}",
            "expect": KEY_EVENT_STOCK.hex(),
            "new": jmp.hex(),
            "why": "feature_precap: key-event sender -> key_event_cb (full release before half release)",
        }
    )
    allowlisted.append((KEY_EVENT_SITE, KEY_EVENT_SITE + 6))

    export_syms = {
        k: hex(syms[k])
        for k in (
            "pc_toggle",
            "pc_sign",
            "precap_gate",
            "precap_cont_req",
            "precap_main",
            "precap_frame_done",
            "precap_take_fail",
            "precap_take_end",
        )
        if k in syms
    }

    return {
        "name": "feature_precap",
        "edits": edits,
        "allowlisted_sites": allowlisted,
        "symbols": export_syms,
    }
