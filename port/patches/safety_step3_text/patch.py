"""Stage 1 safety patch: Setup -> Firmware label & Body version suffix in Section 6 tail."""
from __future__ import annotations

import re
import struct


# v0.5.1 (docs/v0.5.1_fw_label.md, emulator-only): Setup -> Firmware widget rects {s16 x,y,w,h} x2 (640 / 720 layouts),
# stock data in place. The Body label (widget 6) clips at 136 px, 'Caduceus v0' needs ~172 px: label w 136 -> 176 and
# the four ':' widgets (14..17) 30 px right so the label does not run into them. Only for the M.X.Y format, so
# legacy X.Y recipes stay byte-identical.
LABEL_RECT_EDITS = (
    (0x6102A280, "af00910088002800d700910088002800", "af009100b0002800d7009100b0002800", "Body label rect w 136 -> 176"),
    (0x6102A2C0, "45019100120028006d01910012002800", "63019100120028008b01910012002800", "':' rect 14 x +30"),
    (0x6102A2D0, "4501c300120028006d01c30012002800", "6301c300120028008b01c30012002800", "':' rect 15 x +30"),
    (0x6102A2E0, "4501f500120028006d01f50012002800", "6301f500120028008b01f50012002800", "':' rect 16 x +30"),
    (0x6102A2F0, "45012701120028006d01270112002800", "63012701120028008b01270112002800", "':' rect 17 x +30"),
)


def display_strings(version: str) -> tuple[str, str]:
    """Setup -> Firmware text for a --fw-version value: (Body label, 3-char version box).

    'X.Y'   (legacy, v0.1 .. v0.5.0 recipes): label 'Caduceus', box 'X.Y'.
    'M.X.Y' (v0.5.1 on):                      label 'Caduceus vM', box 'X.Y' (0.5.1 -> 'Caduceus v0' / '5.1').
    The box is the stock 3-char field. 'Caduceus vM' (~172 px) needs the widened label rect (LABEL_RECT_EDITS)."""
    if re.fullmatch(r"[0-9]\.[0-9]", version):
        return "Caduceus", version
    m = re.fullmatch(r"([0-9])\.([0-9])\.([0-9])", version)
    if not m:
        raise ValueError(f"firmware version must be X.Y or M.X.Y (single digits: 'Caduceus vMM' does not fit the "
                         f"widened label box, the version box holds 3 chars), got {version!r}")
    return f"Caduceus v{int(m.group(1))}", f"{m.group(2)}.{m.group(3)}"


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    base = int(cfg["stock"]["main_base"], 16)

    # Place code + strings strictly in Section 6 tail (0x6121bd88..0x6121c000, 632 B)
    # Keep 0x6121bd88..0x6121bf00 free for other patches; use 0x6121bf00..0x6121bfe0 with >=16B FF tail guard.
    code_at = 0x6121bf00
    label_at = 0x6121bfb0
    sfx_at = 0x6121bfc0

    desc_addr = int(cfg["hooks"]["fw_body_label_desc"]["site"], 16)
    desc_expect = cfg["hooks"]["fw_body_label_desc"]["stock_hex"]
    # {u16 kind=5 (direct ASCII string), u16 str_id=0x06bd, u32 ptr=label_at}
    desc_new = struct.pack("<HHI", 5, 0x06BD, label_at).hex()

    setter_addr = int(cfg["services"]["fw_text_setter"], 16)

    asm_src = """
    .am33_2
    .text
    .global _start
    .global fw_val
_start:
fw_val:
    cmp 0,a1
    beq fw_tail
    movhu (a1),d0
    cmp 0,d0
    beq fw_tail
    mov sfx_at,a1
fw_tail:
    jmp fw_text_setter
"""
    blob, syms = assemble_asm(
        asm_src,
        code_at,
        {"fw_text_setter": setter_addr, "sfx_at": sfx_at},
    )
    assert len(blob) <= label_at - code_at, f"fw_val overflow: {len(blob)}"

    label_text, box = display_strings(str(helpers.get("version", "0.1")))
    label_bytes = label_text.encode("ascii") + b"\x00"
    assert label_at + len(label_bytes) <= sfx_at, f"label overflow: {label_text!r}"
    version = box
    sfx_bytes = box.encode("utf-16le") + b"\x00\x00"
    assert sfx_at + len(sfx_bytes) <= 0x6121bff0

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{desc_addr:08x}",
            "expect": desc_expect,
            "new": desc_new,
            "why": "Setup->Firmware Body label kind 4->5 pointing to 'Caduceus' in sec-6 tail",
        },
        {
            "kind": "0x100",
            "addr": f"0x{code_at:08x}",
            "expect": ("ff" * len(blob)),
            "new": blob.hex(),
            "why": "fw_val Body version suffix helper in proven sec-6 tail",
        },
        {
            "kind": "0x100",
            "addr": f"0x{label_at:08x}",
            "expect": ("ff" * len(label_bytes)),
            "new": label_bytes.hex(),
            "why": f"ASCII {label_text!r} label in proven sec-6 tail",
        },
        {
            "kind": "0x100",
            "addr": f"0x{sfx_at:08x}",
            "expect": ("ff" * len(sfx_bytes)),
            "new": sfx_bytes.hex(),
            f"why": "UTF-16LE '{version}' Body version replacement in proven sec-6 tail",
        },
    ]

    allow = [(desc_addr, desc_addr + 8)]
    if label_text != "Caduceus":
        for addr, stock, new, why in LABEL_RECT_EDITS:
            got = main_dec[addr - base:addr - base + 16].hex()
            if got != stock:
                raise RuntimeError(f"safety_step3_text: stock mismatch at 0x{addr:08x}: {got}")
            edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock, "new": new,
                          "why": f"Setup->Firmware {why} (fits '{label_text}')"})
            allow.append((addr, addr + 16))
    for hk_key, why in [
        ("fw_viewer_body_2ver", "Redirect 2-version Body setter call to fw_val"),
        ("fw_viewer_body_1ver", "Redirect 1-version Body setter call to fw_val"),
    ]:
        hk = cfg["hooks"][hk_key]
        site = int(hk["site"], 16)
        call_src = ".am33_2\n.text\n.global _start\n_start:\n call tgt,[d2,d3,a2,a3],24\n"
        call_blob, _ = assemble_asm(call_src, site, {"tgt": code_at}, audit=False)
        assert len(call_blob) == 7, f"expected 7B call24, got {len(call_blob)}"
        edits.append(
            {
                "kind": "0x100",
                "addr": f"0x{site:08x}",
                "expect": hk["stock_hex"],
                "new": call_blob.hex(),
                "why": why,
            }
        )
        allow.append((site, site + 7))

    return {"name": "safety_step3_text", "edits": edits, "allowlisted_sites": allow}
