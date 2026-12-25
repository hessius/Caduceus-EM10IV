"""Stage 1 safety patch: Setup -> Firmware label & Body version suffix in Section 6 tail."""
from __future__ import annotations

import re
import struct


# v0.5.1 (docs/v0.5.1_fw_label.md, emulator-only): Setup -> Firmware widget rects {s16 x,y,w,h} x2 (640 / 720 layouts),
# stock data in place. The centred Body version boxes are 46 px wide and only fit 3 chars ('0.5'); '0.5.1' needs ~50 px.
# The M.X.Y format widens the Body boxes around their centres: 1-version box 18 (x 462..508 -> 445..525) and 2-version
# box 1 (26; 413..459 -> 403..469, clear of the ':' at 372..374 and box 30 at 511). Label and ':' stay stock.
# Only for M.X.Y, so legacy X.Y recipes stay byte-identical.
VERSION_RECT_EDITS = (
    (0x6102A300, "a60191002e002800ce0191002e002800", "9501910050002800bd01910050002800", "1-version Body box (widget 18) w 46 -> 80, kept centred"),
    (0x6102A340, "750191002e0028009d0191002e002800", "6b019100420028009301910042002800", "2-version Body box 1 (widget 26) w 46 -> 66, kept centred"),
)
# 'M.X.YL' (a letter at the end, so that every build has a number of its own) needs about 14 px more: wider still, same centres
# (720: x 437..533, and 388..484 between the ':' and box 30).
VERSION_RECT_EDITS_LETTER = (
    (0x6102A300, "a60191002e002800ce0191002e002800", "8d01910060002800b501910060002800", "1-version Body box (widget 18) w 46 -> 96, kept centred"),
    (0x6102A340, "750191002e0028009d0191002e002800", "5c019100600028008401910060002800", "2-version Body box 1 (widget 26) w 46 -> 96, kept centred"),
)


def display_strings(version: str) -> tuple[str, str]:
    """Setup -> Firmware text for a --fw-version value: (Body label, version box).

    'X.Y'   (legacy, v0.1 .. v0.5.0 recipes): 'Caduceus' : 'X.Y' in the stock 3-char box.
    'M.X.Y' (v0.5.1 on):                      'Caduceus' : 'M.X.Y' in the widened box (VERSION_RECT_EDITS).
    'M.X.YL' (v0.5.2H on):                    'Caduceus' : 'M.X.YL', L = A..Z (VERSION_RECT_EDITS_LETTER)."""
    if re.fullmatch(r"[0-9]\.[0-9]", version) or re.fullmatch(r"[0-9]\.[0-9]\.[0-9][A-Z]?", version):
        return "Caduceus", version
    raise ValueError(f"firmware version must be X.Y, M.X.Y or M.X.Y with one capital letter (single digits), "
                     f"got {version!r}")


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]
    base = int(cfg["stock"]["main_base"], 16)

    # Place code + strings strictly in Section 6 tail (0x6121bd88..0x6121c000, 632 B)
    # Keep 0x6121bd88..0x6121bf00 free for other patches; use 0x6121bf00..0x6121bfe0 with >=16B FF tail guard.
    code_at = 0x6121bf00
    label_at = 0x6121bfb0
    sfx_at = 0x6121bfc0
    label_text, box = display_strings(str(helpers.get("version", "0.1")))
    if len(box) > 3:
        # M.X.Y: the UTF-16 box string needs 12 B. The tail around it is packed (fw_val 0x..bf00..18, halation_cpu
        # .hlc_open 0x..bf18..a8 and .hlc_data 0x..bfc8..fc), so use the free 0x6121bfa8..0x6121bfc8 as one block:
        # version at 0x..bfa8 (12 B), label at 0x..bfb4 (9 B). Legacy X.Y keeps the old placement (byte-identical).
        sfx_at = 0x6121bfa8
        label_at = 0x6121bfb4 if len(box) == 5 else 0x6121bfb6      # a letter more: 14 B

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
    assert len(blob) <= 0x18, f"fw_val overflow: {len(blob)} (halation_cpu .hlc_open starts at 0x6121bf18)"

    label_bytes = label_text.encode("ascii") + b"\x00"
    if len(box) > 3:
        assert sfx_at + 2 * len(box) + 2 <= label_at and label_at + len(label_bytes) <= 0x6121bfc8
    else:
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
    if len(box) > 3:
        for addr, stock, new, why in (VERSION_RECT_EDITS if len(box) == 5 else VERSION_RECT_EDITS_LETTER):
            got = main_dec[addr - base:addr - base + 16].hex()
            if got != stock:
                raise RuntimeError(f"safety_step3_text: stock mismatch at 0x{addr:08x}: {got}")
            edits.append({"kind": "0x100", "addr": f"0x{addr:08x}", "expect": stock, "new": new,
                          "why": f"Setup->Firmware {why} (fits '{box}')"})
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
