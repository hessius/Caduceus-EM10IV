"""Replace the 43 stock 256x192 ART filter sample JPEGs in component 0x102
(RES_MODE_PIC) with look-agnostic numbered slot tiles ("1.1", "1.2", "2",
..., "16") matching the camera's ART 1..ART 16 shooting UI badges.

Also hooks the C3D atlas #3 upload (sole vgCreateImageDataDMP caller) to
repaint the 43 96x72 ART sprites (atlas indices 37..79) with numbered tiles
at runtime, overriding the stock sample thumbnails in the live-view strip.
"""
from __future__ import annotations

import io
import math
import struct
from pathlib import Path
from PIL import Image, ImageDraw

C102_DIR_SIZE = 0x2FE0
C102_BASE_FLASH = 0x468E0020
C102_TEMPLATE_IDX = 0x0148
JPEG_HDR_LEN = 589

# Zigzag-to-natural 8x8 index mapping for JPEG DQT extraction.
ZIGZAG = (
    0,  1,  5,  6, 14, 15, 27, 28,
    2,  4,  7, 13, 16, 26, 29, 42,
    3,  8, 12, 17, 25, 30, 41, 43,
    9, 11, 18, 24, 31, 40, 44, 53,
    10, 19, 23, 32, 39, 45, 52, 54,
    20, 22, 33, 38, 46, 51, 55, 60,
    21, 34, 37, 47, 50, 56, 59, 61,
    35, 36, 48, 49, 57, 58, 62, 63,
)

# Exact 43-entry bijection with Wizard_Multirow_SampleImage_Viewer (0x611c0524)
# after table_A (0x60f8a1ac) / table_B (0x60f8a6f0) remapping.
# Maps c102 directory index -> (slot_idx_0_30, tile_label, stock_name).
ART_SAMPLE_SLOTS = {
    0x0148: (0, "1.1", "Pop Art I"),
    0x0149: (1, "1.2", "Pop Art II"),
    0x014A: (2, "2", "Soft Focus"),
    0x014B: (3, "3.1", "Pale&Light Color I"),
    0x014C: (4, "3.2", "Pale&Light Color II"),
    0x014D: (5, "4", "Light Tone"),          # table_A[0x0175] -> 0x014d
    0x014E: (6, "5.1", "Grainy Film I (0)"),
    0x014F: (6, "5.1", "Grainy Film I (1)"),
    0x0150: (6, "5.1", "Grainy Film I (2)"),
    0x0151: (6, "5.1", "Grainy Film I (3)"),
    0x0152: (6, "5.1", "Grainy Film I (4)"),
    0x0153: (7, "5.2", "Grainy Film II (0)"),
    0x0154: (7, "5.2", "Grainy Film II (1)"),
    0x0155: (7, "5.2", "Grainy Film II (2)"),
    0x0156: (7, "5.2", "Grainy Film II (3)"),
    0x0157: (7, "5.2", "Grainy Film II (4)"),
    0x0158: (8, "6.1", "Pin Hole I"),
    0x0159: (9, "6.2", "Pin Hole II"),
    0x015A: (10, "6.3", "Pin Hole III"),
    0x015B: (11, "7.1", "Diorama I"),         # table_A[0x0183] -> 0x015b
    0x015C: (12, "7.2", "Diorama II"),
    0x015D: (13, "8.1", "Cross Process I"),
    0x015E: (14, "8.2", "Cross Process II"),
    0x015F: (15, "9", "Gentle Sepia"),
    0x0160: (16, "10.1", "Dramatic Tone I"),
    0x0161: (17, "10.2", "Dramatic Tone II (0)"),
    0x0162: (17, "10.2", "Dramatic Tone II (1)"),
    0x0163: (17, "10.2", "Dramatic Tone II (2)"),
    0x0164: (17, "10.2", "Dramatic Tone II (3)"),
    0x0165: (17, "10.2", "Dramatic Tone II (4)"),
    0x0166: (18, "11.1", "Key Line I"),
    0x0167: (19, "11.2", "Key Line II"),
    0x0168: (20, "12.1", "Watercolor I"),     # table_A[0x018f] -> 0x0168
    0x0169: (21, "12.2", "Watercolor II"),    # table_A[0x0190] -> 0x0169
    0x016A: (22, "13.1", "Vintage I"),
    0x016B: (23, "13.2", "Vintage II"),
    0x016C: (24, "13.3", "Vintage III"),
    0x016D: (25, "14.1", "Partial Color I"),
    0x016E: (26, "14.2", "Partial Color II"),
    0x016F: (27, "14.3", "Partial Color III"),
    0x0258: (28, "15.1", "Bleach Bypass I"),
    0x0259: (29, "15.2", "Bleach Bypass II"),
    0x025A: (30, "16", "Instant Film"),
}


def _arc_pts(cx: float, cy: float, rx: float, ry: float, deg0: float, deg1: float, steps: int = 16):
    pts = []
    for i in range(steps + 1):
        ang = math.radians(deg0 + (deg1 - deg0) * (i / steps))
        pts.append((cx + rx * math.cos(ang), cy + ry * math.sin(ang)))
    return pts


# Normalized vector glyphs: advance width (relative to height=1.0), list of polylines or dot specs.
def _glyph_spec(ch: str):
    if ch == "0":
        p = (
            _arc_pts(0.32, 0.27, 0.27, 0.27, 180, 360)
            + [(0.59, 0.73)]
            + _arc_pts(0.32, 0.73, 0.27, 0.27, 0, 180)
            + [(0.05, 0.27)]
        )
        return 0.64, [p], []
    if ch == "1":
        return 0.44, [[(0.08, 0.20), (0.28, 0.00), (0.28, 1.00)], [(0.08, 1.00), (0.44, 1.00)]], []
    if ch == "2":
        p = _arc_pts(0.32, 0.25, 0.27, 0.25, 195, 385) + [(0.05, 1.00), (0.59, 1.00)]
        return 0.64, [p], []
    if ch == "3":
        p1 = _arc_pts(0.30, 0.24, 0.25, 0.24, 200, 445)
        p2 = _arc_pts(0.30, 0.74, 0.27, 0.26, -85, 165)
        return 0.62, [p1 + p2], []
    if ch == "4":
        return 0.66, [[(0.47, 1.00), (0.47, 0.00), (0.04, 0.68), (0.61, 0.68)]], []
    if ch == "5":
        p1 = [(0.55, 0.00), (0.10, 0.00), (0.08, 0.44)]
        p2 = _arc_pts(0.31, 0.69, 0.28, 0.31, 225, 515)
        return 0.64, [p1 + p2], []
    if ch == "6":
        top = _arc_pts(0.35, 0.27, 0.27, 0.27, -30, -180, 12) + [(0.05, 0.71)]
        bowl = _arc_pts(0.32, 0.71, 0.27, 0.29, 0, 360, 20)
        return 0.64, [top, bowl], []
    if ch == "7":
        return 0.62, [[(0.05, 0.00), (0.58, 0.00), (0.22, 1.00)]], []
    if ch == "8":
        top = _arc_pts(0.32, 0.24, 0.24, 0.24, 0, 360, 20)
        bot = _arc_pts(0.32, 0.74, 0.27, 0.26, 0, 360, 20)
        return 0.64, [top, bot], []
    if ch == "9":
        top = _arc_pts(0.32, 0.29, 0.27, 0.29, 0, 360, 20)
        stem = [(0.59, 0.29), (0.59, 0.73)] + _arc_pts(0.32, 0.73, 0.27, 0.27, 0, 150, 12)
        return 0.64, [top, stem], []
    if ch == ".":
        return 0.22, [], [(0.11, 0.94, 0.075)]
    if ch == "A":
        return 0.70, [[(0.05, 1.00), (0.35, 0.00), (0.65, 1.00)], [(0.15, 0.68), (0.55, 0.68)]], []
    if ch == "R":
        loop = [(0.08, 1.00), (0.08, 0.00), (0.38, 0.00)] + _arc_pts(0.38, 0.26, 0.24, 0.26, -90, 90, 12) + [(0.08, 0.52)]
        leg = [(0.34, 0.52), (0.60, 1.00)]
        return 0.68, [loop, leg], []
    if ch == "T":
        return 0.64, [[(0.04, 0.00), (0.60, 0.00)], [(0.32, 0.00), (0.32, 1.00)]], []
    raise ValueError(f"Unsupported glyph: {ch!r}")


def _draw_thick_polyline(draw: ImageDraw.ImageDraw, pts, stroke: int, color):
    r = stroke / 2.0
    if len(pts) >= 2:
        draw.line(pts, fill=color, width=stroke, joint="curve")
    for px, py in pts:
        draw.ellipse((px - r, py - r, px + r, py + r), fill=color)


def _draw_vector_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    cx: float,
    cy: float,
    height: float,
    stroke: int,
    color,
    gap_ratio: float = 0.20,
):
    specs = [_glyph_spec(ch) for ch in text]
    gap = height * gap_ratio
    total_w = sum(w * height for w, _, _ in specs) + gap * max(0, len(specs) - 1)
    x = cx - total_w / 2.0
    y = cy - height / 2.0
    for w, lines, dots in specs:
        for poly in lines:
            scaled = [(x + px * height, y + py * height) for px, py in poly]
            _draw_thick_polyline(draw, scaled, stroke, color)
        for dx, dy, dr in dots:
            px, py, pr = x + dx * height, y + dy * height, max(dr * height, stroke * 0.62)
            draw.ellipse((px - pr, py - pr, px + pr, py + pr), fill=color)
        x += w * height + gap


def render_slot_tile(label: str) -> Image.Image:
    """Render a deterministic 256x192 numbered ART slot tile at 4x supersampling."""
    W, H = 1024, 768
    img = Image.new("RGB", (W, H), (24, 28, 34))
    draw = ImageDraw.Draw(img)

    # Inset rounded card with subtle slate border so adjacent thumbnails separate cleanly.
    draw.rounded_rectangle((36, 36, W - 36, H - 36), radius=48, fill=(35, 41, 51), outline=(70, 80, 98), width=8)

    # Top micro-label "ART"
    _draw_vector_text(draw, "ART", cx=W / 2.0, cy=146.0, height=76.0, stroke=16, color=(155, 166, 184), gap_ratio=0.22)

    # Center hero slot number (auto-scaled so 1..4 char strings sit cleanly inside the card)
    if len(label) <= 2:
        num_h, num_stroke, gap_r = 300.0, 44, 0.20
    elif len(label) == 3:
        num_h, num_stroke, gap_r = 264.0, 38, 0.17
    else:
        num_h, num_stroke, gap_r = 224.0, 34, 0.15
    _draw_vector_text(draw, label, cx=W / 2.0, cy=404.0, height=num_h, stroke=num_stroke, color=(245, 247, 250), gap_ratio=gap_r)

    # Subtle warm amber accent bar beneath the slot number
    bar_half_w = 180 if len(label) <= 2 else 220
    draw.rounded_rectangle((W // 2 - bar_half_w, 616, W // 2 + bar_half_w, 634), radius=9, fill=(224, 160, 72))

    return img.resize((256, 192), Image.Resampling.LANCZOS)


def _extract_stock_qtables(template_hdr: bytes) -> dict[int, list[int]]:
    if len(template_hdr) != JPEG_HDR_LEN or template_hdr[:6] != b"\xff\xd8\xff\xdb\x00\x84":
        raise ValueError("Unexpected stock c102 JPEG template header")
    q0_zz = template_hdr[7:71]
    q1_zz = template_hdr[72:136]
    return {
        0: [q0_zz[ZIGZAG[i]] for i in range(64)],
        1: [q1_zz[ZIGZAG[i]] for i in range(64)],
    }


def encode_stock_c102_jpeg(img: Image.Image, template_hdr: bytes) -> bytes:
    """Encode a 256x192 RGB image using stock E140 c102 exact 589-byte JPEG header layout."""
    if img.size != (256, 192) or img.mode != "RGB":
        raise ValueError(f"Expected 256x192 RGB image, got {img.size} {img.mode}")
    qtables = _extract_stock_qtables(template_hdr)
    raw_buf = io.BytesIO()
    img.save(raw_buf, format="JPEG", qtables=qtables, subsampling="4:2:2", optimize=False)
    jb = raw_buf.getvalue()

    if jb[:2] != b"\xff\xd8":
        raise ValueError("Pillow output missing SOI marker")
    dqts, dhts = [], []
    sof = sos = scan_eoi = None
    i = 2
    while i < len(jb) - 1:
        if jb[i] != 0xFF:
            raise ValueError(f"Malformed Pillow JPEG marker at {i}")
        m = jb[i + 1]
        if m == 0xDA:
            ln = struct.unpack_from(">H", jb, i + 2)[0]
            sos = jb[i : i + 2 + ln]
            scan_eoi = jb[i + 2 + ln :]
            break
        ln = struct.unpack_from(">H", jb, i + 2)[0]
        body = jb[i + 4 : i + 2 + ln]
        if m == 0xDB:
            dqts.append(body)
        elif m == 0xC0:
            sof = jb[i : i + 2 + ln]
        elif m == 0xC4:
            dhts.append(body)
        i += 2 + ln

    if not dqts or sof is None or not dhts or sos is None or scan_eoi is None:
        raise ValueError("Incomplete JPEG structure emitted by Pillow")

    dqt_seg = b"\xff\xdb" + struct.pack(">H", 2 + sum(len(x) for x in dqts)) + b"".join(dqts)
    dht_seg = b"\xff\xc4" + struct.pack(">H", 2 + sum(len(x) for x in dhts)) + b"".join(dhts)
    repacked_hdr = b"\xff\xd8" + dqt_seg + sof + dht_seg + sos
    if repacked_hdr != template_hdr:
        raise RuntimeError(f"Repacked JPEG header ({len(repacked_hdr)} B) != stock 589-byte header")

    out = repacked_hdr + scan_eoi
    if not out.endswith(b"\xff\xd9"):
        raise RuntimeError("Repacked JPEG missing EOI marker")

    # Round-trip decode verification
    dec = Image.open(io.BytesIO(out))
    dec.load()
    if dec.size != (256, 192) or dec.mode != "RGB":
        raise RuntimeError(f"Round-trip JPEG decode mismatch: {dec.size} {dec.mode}")
    return out


def patch_c102(c102_dec: bytes) -> tuple[bytes, dict]:
    """Patch all 43 256x192 ART filter sample JPEGs in-place inside component 0x102."""
    buf = bytearray(c102_dec)

    tpl_addr, tpl_alloc, tpl_z0, tpl_z1 = struct.unpack_from("<4I", buf, C102_TEMPLATE_IDX * 16)
    if tpl_z0 or tpl_z1 or tpl_alloc < JPEG_HDR_LEN:
        raise ValueError("Unexpected c102 template directory entry 0x0148")
    tpl_off = tpl_addr - C102_BASE_FLASH
    template_hdr = bytes(buf[tpl_off : tpl_off + JPEG_HDR_LEN])

    encoded_cache: dict[str, bytes] = {}
    slots_audit = []
    total_changed = 0

    for dir_idx in sorted(ART_SAMPLE_SLOTS):
        slot_idx, label, stock_name = ART_SAMPLE_SLOTS[dir_idx]
        addr, alloc_size, z0, z1 = struct.unpack_from("<4I", buf, dir_idx * 16)
        if z0 or z1 or alloc_size < JPEG_HDR_LEN:
            raise ValueError(f"c102 dir[0x{dir_idx:04x}] unexpected entry ({addr:#x}, {alloc_size}, {z0}, {z1})")
        off = addr - C102_BASE_FLASH
        if off < C102_DIR_SIZE or off + alloc_size > len(buf):
            raise ValueError(f"c102 dir[0x{dir_idx:04x}] out of range: off={off:#x} alloc={alloc_size}")

        stock_slot = bytes(buf[off : off + alloc_size])
        if stock_slot[:2] != b"\xff\xd8" or stock_slot[2:6] != b"\xff\xdb\x00\x84" or stock_slot[136:155] != template_hdr[136:155]:
            raise ValueError(f"c102 dir[0x{dir_idx:04x}] ({stock_name}) does not match expected 256x192 4:2:2 stock JPEG")
        eoi = stock_slot.find(b"\xff\xd9", JPEG_HDR_LEN)
        if eoi < 0 or any(stock_slot[eoi + 2 :]):
            raise ValueError(f"c102 dir[0x{dir_idx:04x}] ({stock_name}) missing EOI or has non-zero tail")

        if label not in encoded_cache:
            encoded_cache[label] = encode_stock_c102_jpeg(render_slot_tile(label), template_hdr)
        jpeg_bytes = encoded_cache[label]
        if len(jpeg_bytes) > alloc_size:
            raise RuntimeError(
                f"c102 dir[0x{dir_idx:04x}] label {label!r}: encoded {len(jpeg_bytes)} B > alloc {alloc_size} B"
            )

        padded = jpeg_bytes + b"\x00" * (alloc_size - len(jpeg_bytes))
        total_changed += sum(a != b for a, b in zip(stock_slot, padded))
        buf[off : off + alloc_size] = padded

        slots_audit.append(
            dict(
                dir_idx=f"0x{dir_idx:04x}",
                slot_idx=slot_idx,
                label=label,
                stock_name=stock_name,
                off=f"0x{off:06x}",
                end=f"0x{off + alloc_size:06x}",
                alloc_size=alloc_size,
                jpeg_len=len(jpeg_bytes),
            )
        )

    audit = dict(
        component="0x102",
        slot_count=len(slots_audit),
        unique_labels=len(encoded_cache),
        min_jpeg_len=min(s["jpeg_len"] for s in slots_audit),
        max_jpeg_len=max(s["jpeg_len"] for s in slots_audit),
        changed_bytes=total_changed,
        slots=slots_audit,
    )
    return bytes(buf), audit


def build(cfg: dict, main_dec: bytes, helpers: dict) -> dict:
    assemble_asm = helpers["assemble_asm"]

    hk = cfg["hooks"]["art_atlas_hook"]
    site = int(hk["site"], 16)
    stock_callee = int(hk["callee"], 16)  # vgCreateImageDataDMP
    stock_resume = site + 7  # instruction after the 7-byte hook site
    expect = hk["expect"]

    # Proven Section 7 tail: 0x61378c68..0x61379000 (920 B).
    # Place at 0x61378c80 with 864 B max budget.
    sec7_at = 0x61378C80
    sec7_limit = 0x61378FE0  # 864 B from sec7_at

    # Assemble art_atlas.s with required symbols
    syms = {
        "E140_VG_CREATE_IMG": stock_callee,
        "E140_ATLAS_RESUME": stock_resume,
    }
    src = (Path(__file__).resolve().parent / "art_atlas.s").read_text()
    _, pre = assemble_asm(src, sec7_at, syms, audit=False)
    blob, out = assemble_asm(
        src,
        sec7_at,
        syms,
        code_ranges=[(sec7_at, pre.get("data_start", sec7_at + len(pre)))],
        audit=True,
    )
    if sec7_at + len(blob) > sec7_limit:
        raise RuntimeError(
            f"art_atlas overflowed Section 7 tail: {len(blob)} B > {sec7_limit - sec7_at}"
        )

    # 7-byte jmp hook at 0x60c50d86 (stock is 7-byte call with frame size 32)
    # Replace with jmp to art_atlas_hook + 2 nops (7 bytes total)
    # Trampoline uses jmp + movm to preserve SP exactly for vgCreateImageDataDMP
    def make_jmp(src_addr: int, tgt_addr: int, total_len: int) -> bytes:
        # MN33 AM33 jmp encoding: jmp tgt (5 bytes)
        # Pad with nops to total_len
        nops = "nop\n" * (total_len - 5)
        jmp_src = f".am33_2\n.text\n.global _start\n_start:\n jmp tgt\n {nops}"
        b, _ = assemble_asm(jmp_src, src_addr, {"tgt": tgt_addr}, audit=False)
        assert len(b) == total_len, f"expected {total_len}B jmp+nop, got {len(b)}: {b.hex()}"
        return b

    jmp_blob = make_jmp(site, out["art_atlas_hook"], 7)

    edits = [
        {
            "kind": "0x100",
            "addr": f"0x{sec7_at:08x}",
            "expect": ("ff" * len(blob)),
            "new": blob.hex(),
            "why": (
                f"ART atlas #3 tile drawer in proven sec-7 tail ({len(blob)} B, "
                f"art_atlas_hook=0x{out['art_atlas_hook']:08x} art_atlas_draw=0x{out['art_atlas_draw']:08x})"
            ),
        },
        {
            "kind": "0x100",
            "addr": f"0x{site:08x}",
            "expect": expect,
            "new": jmp_blob.hex(),
            "why": "Hook c3d_load_atlas vgCreateImageDataDMP call -> sec-7 art_atlas_hook (jmp + movm trampoline preserves SP for correct stack args)",
        },
    ]

    # Keep 0x100 edits empty so edits.json remains 100% 0x100-only for om-emu.
    # Component 0x102 patching is applied at OE package emission time.
    return {
        "name": "feature_art_thumbnails",
        "edits": edits,
        "allowlisted_sites": [(site, site + 7)],
        "component_patches": {0x102: patch_c102},
        "symbols": {
            "art_atlas_hook": hex(out["art_atlas_hook"]),
            "art_atlas_draw": hex(out["art_atlas_draw"]),
        },
    }
